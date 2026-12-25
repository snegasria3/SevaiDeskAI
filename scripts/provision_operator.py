"""Create a centre operator for local use. The password is typed, never passed as an argument."""

import argparse
import getpass
import os

from sqlalchemy import select

from backend.app.centre import core
from backend.app.centre.db import Centre, Operator
from backend.app.settings import Settings


def provision(settings: Settings, centre: str, username: str, name: str, role: str, password: str):
    if len(password) < 10:
        raise SystemExit("Use at least 10 characters.")
    store = core.Centre(settings, __import__("time").time)
    try:
        with store.open()[1]() as db:
            username = username.strip().lower()
            if db.scalar(select(Operator).where(Operator.username == username)):
                return False
            row = db.scalar(select(Centre).where(Centre.name == centre))
            if row is None:
                row = Centre(id=core.new_id(), name=centre, created_at=store.clock())
                db.add(row)
                db.flush()
            db.add(
                Operator(
                    id=core.new_id(),
                    centre_id=row.id,
                    username=username,
                    name=name,
                    role=role,
                    password_hash=core.hasher.hash(password),
                )
            )
            db.commit()
            return True
    finally:
        store.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--centre", default="My service centre")
    parser.add_argument("--username", required=True)
    parser.add_argument("--name")
    parser.add_argument("--role", choices=("owner", "operator"), default="owner")
    parser.add_argument("--password-env", help="Read the password from this variable (tests)")
    args = parser.parse_args()
    if args.password_env:
        password = os.environ[args.password_env]
    else:
        password = getpass.getpass("New password (10+ characters): ")
        if password != getpass.getpass("Repeat it: "):
            raise SystemExit("Passwords do not match.")
    created = provision(
        Settings(), args.centre, args.username, args.name or args.username, args.role, password
    )
    print("Operator created." if created else "That username already exists.")


if __name__ == "__main__":
    main()
