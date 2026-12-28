import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import inspect, text

from app.database import engine


def migrate():
    with engine.begin() as connection:
        inspector = inspect(connection)

        if not inspector.has_table("lesson_versions"):
            raise RuntimeError("lesson_versions table does not exist.")

        if not inspector.has_table("users"):
            raise RuntimeError("users table does not exist.")

        columns = {
            column["name"]
            for column in inspector.get_columns("lesson_versions")
        }

        if "published_by" in columns:
            print("Already migrated: published_by exists.")
            return

        connection.execute(text(
            "ALTER TABLE lesson_versions "
            "ADD COLUMN published_by VARCHAR(50) REFERENCES users(id)"
        ))

        print("Migration successful: added lesson_versions.published_by.")


if __name__ == "__main__":
    migrate()
