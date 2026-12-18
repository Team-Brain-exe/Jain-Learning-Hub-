import os
import json
import pytest
from unittest.mock import patch

from app.ai.extractors.audio_video_extractor import AudioVideoExtractor, format_timestamp, generate_webvtt
from app.ai.pipeline import AIReviewPipeline
from app.ai.verifier import ContentVerifier
from app.ai.schemas import ContentSegment, LocationType, ClaimAssessmentType, FindingSeverity
from app.models.course import Course, CourseLifecycleStatus, MediaAsset, UploadSessionStatus
from app.models.ai_review import AIReviewJob, AIJobStatus
from app.services.ai_review_service import AIReviewService
from app.services.storage_service import StorageService


@pytest.fixture
def demo_dir():
    return os.path.join(
        os.path.dirname(os.path.dirname(__file__)),
        "demo_assets"
    )


def test_audio_video_extractor_handles_supported_formats():
    extractor = AudioVideoExtractor()
    assert extractor.can_handle("lecture.mp4", "video/mp4") is True
    assert extractor.can_handle("lecture.mov", "video/quicktime") is True
    assert extractor.can_handle("audio.mp3", "audio/mpeg") is True
    assert extractor.can_handle("audio.wav", "audio/wav") is True
    assert extractor.can_handle("document.pdf", "application/pdf") is False


def test_actual_uploaded_video_transcription_with_sidecars(demo_dir):
    """
    Test 1: Actual uploaded video transcription.
    Verifies that AudioVideoExtractor correctly parses existing demo video sidecars
    (.transcript.txt and .vtt), producing timestamped ContentSegments.
    """
    extractor = AudioVideoExtractor()
    video_path = os.path.join(demo_dir, "demo_lecture.mp4")
    assert os.path.isfile(video_path), "demo_lecture.mp4 must exist in demo_assets"

    segments = extractor.extract(
        file_path=video_path,
        asset_id="asset-video-001",
        asset_name="demo_lecture.mp4"
    )

    assert len(segments) >= 5
    assert segments[0].location_type == LocationType.TIMESTAMP
    assert "00:05" in segments[0].location_value
    assert "engineering seminar" in segments[0].text.lower()

    # Verify timestamp at 02:40
    seg_py = next((s for s in segments if "02:40" in s.location_value), None)
    assert seg_py is not None
    assert "compiled-only" in seg_py.text
    assert seg_py.metadata["timestamp_seconds"] == 160
    assert seg_py.metadata["asset_name"] == "demo_lecture.mp4"

    # Verify WebVTT generator from segments
    raw_dicts = [
        {"start": s.metadata["timestamp_seconds"], "end": s.metadata["timestamp_seconds"] + 15, "text": s.text}
        for s in segments
    ]
    webvtt_out = generate_webvtt(raw_dicts)
    assert "WEBVTT" in webvtt_out
    assert "-->" in webvtt_out


def test_video_transcription_srt_and_json_parsing(tmp_path):
    """
    Test 1b: Verify .srt SubRip and .json subtitle sidecars are cleanly parsed.
    """
    extractor = AudioVideoExtractor()

    # Create dummy mp4 file
    dummy_video = tmp_path / "custom_lecture.mp4"
    dummy_video.write_bytes(b"dummy mp4 video binary content")

    # 1. Test SRT sidecar
    srt_file = tmp_path / "custom_lecture.srt"
    srt_file.write_text(
        "1\n00:01:20,000 --> 00:01:25,000\nFirst spoken line in SRT format.\n\n"
        "2\n00:02:40,500 --> 00:02:45,000\nPython is a compiled-only programming language.\n"
    )

    srt_segments = extractor.extract(
        file_path=str(dummy_video),
        asset_id="asset-srt-001",
        asset_name="custom_lecture.mp4"
    )
    assert len(srt_segments) == 2
    assert srt_segments[0].location_value == "timestamp: 01:20"
    assert srt_segments[0].text == "First spoken line in SRT format."
    assert srt_segments[1].location_value == "timestamp: 02:40"
    assert "compiled-only" in srt_segments[1].text

    # Remove SRT to test JSON
    srt_file.unlink()

    # 2. Test JSON sidecar
    json_file = tmp_path / "custom_lecture.json"
    json_file.write_text(json.dumps({
        "segments": [
            {"start": 10, "text": "JSON intro segment."},
            {"start": 75, "text": "JSON second segment at one minute fifteen."}
        ]
    }))

    json_segments = extractor.extract(
        file_path=str(dummy_video),
        asset_id="asset-json-001",
        asset_name="custom_lecture.mp4"
    )
    assert len(json_segments) == 2
    assert json_segments[0].location_value == "timestamp: 00:10"
    assert json_segments[0].text == "JSON intro segment."
    assert json_segments[1].location_value == "timestamp: 01:15"


def test_unprocessed_video_never_labeled_as_verified(tmp_path):
    """
    Test 2 & 5: Handle failed or incomplete processing.
    Never label unprocessed content as verified!
    When speech transcription is unavailable, status transitions to PARTIAL
    and informs faculty that manual review is required.
    """
    extractor = AudioVideoExtractor()

    # Video with NO sidecar transcript anywhere
    video_no_sidecar = tmp_path / "standalone_raw_video.mp4"
    video_no_sidecar.write_bytes(b"dummy raw video content without transcript")

    segments = extractor.extract(
        file_path=str(video_no_sidecar),
        asset_id="asset-raw-001",
        asset_name="standalone_raw_video.mp4"
    )

    assert len(segments) == 1
    unprocessed_seg = segments[0]

    # CRITICAL: MUST NEVER say 'verified'
    assert "verified" not in unprocessed_seg.text.lower(), "Unprocessed media MUST NOT be labeled as verified"
    assert "unavailable" in unprocessed_seg.text.lower()
    assert "manual faculty review" in unprocessed_seg.text.lower()
    assert unprocessed_seg.metadata.get("transcription_available") is False
    assert unprocessed_seg.metadata.get("requires_manual_review") is True
    assert unprocessed_seg.metadata.get("is_unprocessed") is True

    # Now run this through the AIReviewPipeline
    pipeline = AIReviewPipeline()
    report = pipeline.process_assets(
        submission_id="sub-test-unprocessed",
        assets=[{
            "asset_id": "asset-raw-001",
            "file_name": "standalone_raw_video.mp4",
            "file_path": str(video_no_sidecar),
            "mime_type": "video/mp4"
        }]
    )

    # CRITICAL: Pipeline status MUST be PARTIAL, NOT COMPLETED
    assert report.status == "PARTIAL", f"Expected PARTIAL status for unprocessed media, got {report.status}"
    assert "Speech transcription unavailable" in report.summary
    assert "manual faculty review required" in report.summary.lower()


def test_factual_error_detection_in_video_transcript(demo_dir):
    """
    Test 3: Validate factual error detection using known test example.
    Segment at 02:40 says: 'Python is a compiled-only programming language.'
    Verifier must detect POTENTIAL_ERROR with bytecode explanation and suggested correction.
    """
    verifier = ContentVerifier()
    extractor = AudioVideoExtractor()
    video_path = os.path.join(demo_dir, "demo_lecture.mp4")

    segments = extractor.extract(
        file_path=video_path,
        asset_id="asset-video-py",
        asset_name="demo_lecture.mp4"
    )

    # Extract claims
    claims = verifier.extract_candidate_claims(segments)
    py_claim = next((c for c in claims if "compiled-only" in c[0]), None)
    assert py_claim is not None, "Candidate claim for Python compilation should be extracted"

    claim_text, segment = py_claim
    finding = verifier.verify_claim(claim_text, segment)

    assert finding is not None
    assert finding.finding_type == ClaimAssessmentType.POTENTIAL_ERROR
    assert finding.severity == FindingSeverity.MEDIUM
    assert finding.source_location is not None
    assert finding.source_location.location_value == "timestamp: 02:40"
    assert finding.source_location.timestamp_seconds == 160
    assert "bytecode" in finding.explanation.lower() or "bytecode" in finding.suggested_correction.lower()
    assert finding.suggested_correction is not None
    assert finding.requires_human_review is True


def test_cross_asset_contradiction_between_video_and_slides():
    """
    Test 4: Validate cross-asset contradiction detection.
    Video audio segment claims:
      'Also notice that binary search lookup is O(1) in all scenarios.' at timestamp 04:15
    Slide deck segment claims:
      'Binary search lookup is O(log n) time complexity.' at Slide 4
    Verifier must flag a CONTRADICTION finding with HIGH severity.
    """
    verifier = ContentVerifier()

    video_segment = ContentSegment(
        asset_id="asset-video-001",
        segment_index=3,
        location_type=LocationType.TIMESTAMP,
        location_value="timestamp: 04:15",
        text="Also notice that binary search lookup is O(1) in all scenarios.",
        metadata={"asset_name": "lecture_video.mp4", "timestamp_seconds": 255}
    )

    slide_segment = ContentSegment(
        asset_id="asset-slide-002",
        segment_index=4,
        location_type=LocationType.SLIDE,
        location_value="Slide 4",
        text="Binary search requires a sorted array and achieves O(log n) time complexity.",
        metadata={"asset_name": "algorithms_deck.pptx", "slide_number": 4}
    )

    contradictions = verifier.check_cross_asset_contradictions([video_segment, slide_segment])

    assert len(contradictions) >= 1
    c = contradictions[0]
    assert c.finding_type == ClaimAssessmentType.CONTRADICTION
    assert c.severity == FindingSeverity.HIGH
    assert c.source_location.location_value in ["timestamp: 04:15", "Slide 4"]
    assert c.conflicting_source_location.location_value in ["timestamp: 04:15", "Slide 4"]
    assert "O(log n)" in c.suggested_correction
    assert c.requires_human_review is True


def test_corrupted_or_empty_media_file_handling(tmp_path):
    """
    Test 5b: Zero-byte or missing media files must fail gracefully
    and not crash or falsely claim verification.
    """
    extractor = AudioVideoExtractor()

    # Zero-byte media file
    empty_video = tmp_path / "empty_corrupt.mp4"
    empty_video.write_bytes(b"")

    segments = extractor.extract(
        file_path=str(empty_video),
        asset_id="asset-corrupt-001",
        asset_name="empty_corrupt.mp4"
    )

    assert len(segments) == 1
    assert "Extraction Failure" in segments[0].text or "empty" in segments[0].text
    assert "verified" not in segments[0].text.lower()

    # Pipeline on corrupted asset
    pipeline = AIReviewPipeline()
    report = pipeline.process_assets(
        submission_id="sub-corrupted",
        assets=[{
            "asset_id": "asset-corrupt-001",
            "file_name": "empty_corrupt.mp4",
            "file_path": str(empty_video),
            "mime_type": "video/mp4"
        }]
    )

    # When all assets have extraction failures, status must be FAILED or PARTIAL
    assert report.status in ["FAILED", "PARTIAL"]
    assert report.status != "COMPLETED"


def test_e2e_ai_review_service_with_transcripts_persistence(db_session, demo_dir):
    """
    Test 6: Full end-to-end service execution.
    Verifies that AIReviewService.trigger_ai_review runs the pipeline,
    stores transcripts_json with timestamped segments, and records structured findings
    accessible to faculty reviewers.
    """
    course = Course(
        id="course_video_transcription_test",
        creator_id="student_creator",
        permission_id="perm_e2e_test_001",
        title="Python Performance and Algorithms",
        slug="py-perf-algo-test",
        description="Course with real video and transcript checking.",
        category="academic",
        level="intermediate",
        status=CourseLifecycleStatus.SUBMITTED,
        faculty_reviewer_id="fac_reviewer"
    )
    db_session.add(course)

    video_path = os.path.join(demo_dir, "demo_lecture.mp4")
    asset_video = MediaAsset(
        id="asset_video_transcribe_e2e",
        course_id=course.id,
        uploader_id="student_creator",
        permission_id="perm_e2e_test_001",
        file_name="demo_lecture.mp4",
        file_type="video",
        mime_type="video/mp4",
        file_size_bytes=os.path.getsize(video_path),
        storage_key="backend/demo_assets/demo_lecture.mp4",
        upload_status=UploadSessionStatus.FINALIZED
    )
    db_session.add(asset_video)
    db_session.commit()

    # Trigger AI review
    job = AIReviewService.trigger_ai_review(db=db_session, course=course)

    assert job is not None
    assert job.status in [AIJobStatus.COMPLETED, AIJobStatus.PARTIAL]
    assert job.transcripts_json is not None

    # Parse stored transcripts
    transcripts_map = json.loads(job.transcripts_json)
    assert "asset_video_transcribe_e2e" in transcripts_map
    segs = transcripts_map["asset_video_transcribe_e2e"]
    assert len(segs) >= 5

    # Check timestamps and text in stored JSON
    ts_values = [s.get("location_value") for s in segs]
    assert any("02:40" in str(v) for v in ts_values)

    # Check findings generated for faculty review
    findings = job.findings
    assert len(findings) > 0
    py_error = next((f for f in findings if "compiled-only" in f.claim.lower()), None)
    assert py_error is not None
    assert "timestamp: 02:40" in py_error.source_location
    assert py_error.suggested_correction is not None
    assert py_error.requires_human_review is True
