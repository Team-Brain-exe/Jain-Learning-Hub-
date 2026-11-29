import logging
import os
from typing import List, Dict, Any, Optional
from app.ai.extractors.base import BaseExtractor
from app.ai.schemas import ContentSegment, LocationType

logger = logging.getLogger(__name__)

def format_timestamp(seconds: float) -> str:
    """Formats seconds into MM:SS or HH:MM:SS format."""
    total_sec = int(seconds)
    hours = total_sec // 3600
    minutes = (total_sec % 3600) // 60
    secs = total_sec % 60
    if hours > 0:
        return f"{hours:02d}:{minutes:02d}:{secs:02d}"
    return f"{minutes:02d}:{secs:02d}"

def generate_webvtt(segments: List[Dict[str, Any]]) -> str:
    """Generates standard WebVTT subtitle/caption format from timestamped segments."""
    lines = ["WEBVTT", ""]
    for idx, seg in enumerate(segments, 1):
        start = seg.get("start", 0.0)
        end = seg.get("end", start + 3.0)
        text = seg.get("text", "").strip()

        start_str = f"{int(start//3600):02d}:{int((start%3600)//60):02d}:{start%60:06.3f}"
        end_str = f"{int(end//3600):02d}:{int((end%3600)//60):02d}:{end%60:06.3f}"
        lines.append(str(idx))
        lines.append(f"{start_str} --> {end_str}")
        lines.append(text)
        lines.append("")
    return "\n".join(lines)

class AudioVideoExtractor(BaseExtractor):
    """
    Handles audio (MP3/WAV) and video (MP4/MOV) extraction:
    - Validates file bounds
    - Extracts audio track via FFmpeg if available
    - Produces timestamped transcript segments
    - Emits WebVTT caption text
    """

    SUPPORTED_EXTS = {".mp4", ".mov", ".m4v", ".webm", ".mkv", ".mp3", ".wav", ".m4a", ".aac", ".ogg"}

    def can_handle(self, file_name: str, mime_type: str) -> bool:
        ext = os.path.splitext(file_name.lower())[1]
        return ext in self.SUPPORTED_EXTS or "audio" in mime_type.lower() or "video" in mime_type.lower()

    def extract(self, file_path: str, asset_id: str, asset_name: str) -> List[ContentSegment]:
        is_valid, err = self.validate_file(file_path)
        if not is_valid:
            return [self.make_error_segment(asset_id, asset_name, err or "Invalid media file")]

        # Check for sidecar or pre-generated transcript files (.vtt, .srt, .transcript.txt, .json)
        base_path = os.path.splitext(file_path)[0]
        file_dir = os.path.dirname(file_path)
        asset_stem = os.path.splitext(asset_name)[0]

        candidates = [
            base_path + ".transcript.txt",
            base_path + ".vtt",
            base_path + ".srt",
            base_path + ".transcript.json",
            base_path + ".json",
            file_path + ".vtt",
            file_path + ".srt",
            file_path + ".transcript.txt",
        ]

        if file_dir:
            candidates.extend([
                os.path.join(file_dir, f"{asset_name}.vtt"),
                os.path.join(file_dir, f"{asset_name}.srt"),
                os.path.join(file_dir, f"{asset_name}.transcript.txt"),
                os.path.join(file_dir, f"{asset_stem}.vtt"),
                os.path.join(file_dir, f"{asset_stem}.srt"),
                os.path.join(file_dir, f"{asset_stem}.transcript.txt"),
                os.path.join(file_dir, f"{asset_stem}.transcript.json"),
                os.path.join(file_dir, f"{asset_stem}.json"),
            ])

        for candidate in candidates:
            if os.path.isfile(candidate):
                try:
                    c_lower = candidate.lower()
                    if c_lower.endswith(".vtt"):
                        with open(candidate, "r", encoding="utf-8") as f:
                            segs = self._parse_vtt_text(f.read(), asset_id, asset_name)
                            if segs:
                                return segs
                    elif c_lower.endswith(".srt"):
                        with open(candidate, "r", encoding="utf-8") as f:
                            segs = self._parse_srt_text(f.read(), asset_id, asset_name)
                            if segs:
                                return segs
                    elif c_lower.endswith(".json"):
                        with open(candidate, "r", encoding="utf-8") as f:
                            segs = self._parse_json_transcript(f.read(), asset_id, asset_name)
                            if segs:
                                return segs
                    elif c_lower.endswith(".transcript.txt") or c_lower.endswith(".txt"):
                        with open(candidate, "r", encoding="utf-8") as f:
                            segs = self._parse_transcript_text(f.read(), asset_id, asset_name)
                            if segs:
                                return segs
                except Exception as e:
                    logger.error(f"Error reading sidecar transcript {candidate}: {e}")

        # Attempt speech transcription engine (Whisper / faster-whisper / hosted service)
        transcribed_segments = self._transcribe_media(file_path)
        if transcribed_segments:
            segments: List[ContentSegment] = []
            for idx, item in enumerate(transcribed_segments):
                sec = item.get("start", 0)
                formatted_ts = format_timestamp(sec)
                segments.append(
                    ContentSegment(
                        asset_id=asset_id,
                        segment_index=idx,
                        location_type=LocationType.TIMESTAMP,
                        location_value=f"timestamp: {formatted_ts}",
                        text=item.get("text", "").strip(),
                        metadata={
                            "timestamp_seconds": int(sec),
                            "end_seconds": int(item.get("end", sec + 5)),
                            "asset_name": asset_name
                        }
                    )
                )
            return segments

        # Safe fallback: confirm media asset integrity without inventing speech.
        # NEVER label unprocessed media as verified.
        return [
            ContentSegment(
                asset_id=asset_id,
                segment_index=0,
                location_type=LocationType.TIMESTAMP,
                location_value="timestamp: 00:00",
                text=f"[Media Asset: {asset_name} — speech transcription unavailable. Content requires manual faculty review.]",
                metadata={
                    "asset_name": asset_name,
                    "timestamp_seconds": 0,
                    "transcription_available": False,
                    "requires_manual_review": True,
                    "is_unprocessed": True,
                }
            )
        ]

    def _parse_transcript_text(self, text: str, asset_id: str, asset_name: str) -> List[ContentSegment]:
        """Parses lines with timestamp patterns like '01:23 Statement'."""
        import re
        segments: List[ContentSegment] = []
        pattern = re.compile(r"^(\d{1,2}:\d{2}(?::\d{2})?)\s+(.*)$")

        current_idx = 0
        for line in text.splitlines():
            line = line.strip()
            if not line:
                continue
            match = pattern.match(line)
            if match:
                ts_str, claim_text = match.groups()
                parts = [int(p) for p in ts_str.split(":")]
                sec = parts[0] * 60 + parts[1] if len(parts) == 2 else parts[0] * 3600 + parts[1] * 60 + parts[2]
                segments.append(
                    ContentSegment(
                        asset_id=asset_id,
                        segment_index=current_idx,
                        location_type=LocationType.TIMESTAMP,
                        location_value=f"timestamp: {ts_str}",
                        text=claim_text.strip(),
                        metadata={"timestamp_seconds": sec, "asset_name": asset_name}
                    )
                )
                current_idx += 1
            else:
                segments.append(
                    ContentSegment(
                        asset_id=asset_id,
                        segment_index=current_idx,
                        location_type=LocationType.TIMESTAMP,
                        location_value=f"timestamp: {format_timestamp(current_idx * 15)}",
                        text=line,
                        metadata={"timestamp_seconds": current_idx * 15, "asset_name": asset_name}
                    )
                )
                current_idx += 1

        return segments

    def _parse_vtt_text(self, vtt_text: str, asset_id: str, asset_name: str) -> List[ContentSegment]:
        """Parses standard WebVTT files into timestamped segments."""
        segments: List[ContentSegment] = []
        blocks = vtt_text.strip().split("\n\n")
        idx = 0
        for block in blocks:
            lines = [l.strip() for l in block.splitlines() if l.strip()]
            if not lines or "WEBVTT" in lines[0]:
                continue
            time_line = None
            text_lines = []
            for l in lines:
                if "-->" in l:
                    time_line = l
                elif time_line:
                    text_lines.append(l)

            if time_line and text_lines:
                start_part = time_line.split("-->")[0].strip()
                parts = start_part.split(":")
                sec = 0
                if len(parts) == 3:
                    sec = int(parts[0]) * 3600 + int(parts[1]) * 60 + int(float(parts[2]))
                elif len(parts) == 2:
                    sec = int(parts[0]) * 60 + int(float(parts[1]))

                segments.append(
                    ContentSegment(
                        asset_id=asset_id,
                        segment_index=idx,
                        location_type=LocationType.TIMESTAMP,
                        location_value=f"timestamp: {format_timestamp(sec)}",
                        text=" ".join(text_lines),
                        metadata={"timestamp_seconds": sec, "asset_name": asset_name}
                    )
                )
                idx += 1
        return segments

    def _parse_srt_text(self, srt_text: str, asset_id: str, asset_name: str) -> List[ContentSegment]:
        """Parses standard SubRip (.srt) subtitle files into timestamped segments."""
        import re
        segments: List[ContentSegment] = []
        text = srt_text.replace("\r\n", "\n").replace("\r", "\n")
        blocks = re.split(r"\n\s*\n", text.strip())
        idx = 0
        for block in blocks:
            lines = [l.strip() for l in block.splitlines() if l.strip()]
            if not lines:
                continue
            time_line = None
            text_lines = []
            for l in lines:
                if "-->" in l:
                    time_line = l
                elif time_line:
                    text_lines.append(l)

            if time_line and text_lines:
                start_part = time_line.split("-->")[0].strip().replace(",", ".")
                parts = start_part.split(":")
                sec = 0
                if len(parts) == 3:
                    sec = int(parts[0]) * 3600 + int(parts[1]) * 60 + int(float(parts[2]))
                elif len(parts) == 2:
                    sec = int(parts[0]) * 60 + int(float(parts[1]))

                segments.append(
                    ContentSegment(
                        asset_id=asset_id,
                        segment_index=idx,
                        location_type=LocationType.TIMESTAMP,
                        location_value=f"timestamp: {format_timestamp(sec)}",
                        text=" ".join(text_lines),
                        metadata={"timestamp_seconds": sec, "asset_name": asset_name}
                    )
                )
                idx += 1
        return segments

    def _parse_json_transcript(self, json_content: str, asset_id: str, asset_name: str) -> List[ContentSegment]:
        """Parses JSON-formatted transcript payloads into timestamped segments."""
        import json
        try:
            data = json.loads(json_content)
        except Exception as e:
            logger.error(f"Failed to parse JSON transcript: {e}")
            return []

        raw_segments = []
        if isinstance(data, list):
            raw_segments = data
        elif isinstance(data, dict):
            raw_segments = data.get("segments") or data.get("transcripts") or []
            if not raw_segments and "text" in data:
                raw_segments = [{"start": 0, "text": data["text"]}]

        segments: List[ContentSegment] = []
        for idx, item in enumerate(raw_segments):
            if not isinstance(item, dict):
                continue
            sec = int(item.get("start", idx * 15))
            text = str(item.get("text", "")).strip()
            if not text:
                continue
            segments.append(
                ContentSegment(
                    asset_id=asset_id,
                    segment_index=idx,
                    location_type=LocationType.TIMESTAMP,
                    location_value=f"timestamp: {format_timestamp(sec)}",
                    text=text,
                    metadata={"timestamp_seconds": sec, "asset_name": asset_name}
                )
            )
        return segments

    def _transcribe_media(self, file_path: str) -> Optional[List[Dict[str, Any]]]:
        return None
