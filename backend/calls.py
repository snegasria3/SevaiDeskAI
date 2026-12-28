"""Phone calls to customers, placed by the operator's own calling agent.

Sarvam Voice Agents rings the customer and speaks the sentence this module gives it. The agent, the
number that rings and the money belong to the operator: their calling details come with each request
and are used once. Nothing about a call is stored or logged here.
"""

from datetime import datetime, timedelta, timezone
from typing import Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field

URL = "https://apps.sarvam.ai/api/outbounds/v1/orgs/{org}/workspaces/{workspace}/outbounds"
INDIA = timezone(timedelta(hours=5, minutes=30))
# Nobody is rung early in the morning or at night, whatever the browser's clock says.
FROM, UNTIL = 9, 21
ID = r"^[A-Za-z0-9_-]{2,100}$"


class CallBody(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    org: str = Field(pattern=ID)
    workspace: str = Field(pattern=ID)
    agent: str = Field(pattern=ID)
    version: int = Field(ge=1, le=10_000)
    connection: str = Field(pattern=ID)
    caller: str = Field(pattern=r"^\+?\d{8,15}$")
    to: str = Field(pattern=r"^[6-9]\d{9}$")
    words: str = Field(min_length=10, max_length=500)
    lang: Literal["ta", "en"] = "ta"


class CallProblem(Exception):
    def __init__(self, code: str):
        self.code = code


class Calls:
    def __init__(self, transport: httpx.BaseTransport | None = None, now=None):
        self.http = httpx.Client(timeout=20, transport=transport)
        self.now = now or (lambda: datetime.now(INDIA))

    def ring(self, body: CallBody, key: str) -> str:
        """Asks for one call and gives its id. It rings a moment later."""
        if not FROM <= self.now().hour < UNTIL:
            raise CallProblem("call_hours")
        try:
            answer = self.http.post(
                URL.format(org=body.org, workspace=body.workspace),
                headers={"X-API-Key": key},
                json={
                    "app_config": {
                        "app_id": body.agent,
                        "app_version": body.version,
                        "app_type": "agent",
                        "connection_config": {
                            "connection_id": body.connection,
                            "agent_phone_number": body.caller,
                        },
                        "app_overrides": {
                            "initial_bot_message": body.words,
                            "initial_language_name": "Tamil" if body.lang == "ta" else "English",
                        },
                    },
                    "user_config": {"user_phone_number": "+91" + body.to},
                },
            )
        except httpx.HTTPError as error:
            raise CallProblem("call_failed") from error
        if answer.status_code in {401, 403}:
            raise CallProblem("call_key")
        if answer.status_code == 402:
            raise CallProblem("provider_credits")
        if answer.status_code in {400, 404, 409, 422}:
            raise CallProblem("call_setup")
        try:
            return str(answer.raise_for_status().json()["attempt_id"])
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
            raise CallProblem("call_failed") from error
