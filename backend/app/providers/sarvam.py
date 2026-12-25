"""Sarvam v2 calls with fixed destinations and a per-operation request ceiling."""

import re
from typing import Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field
from sarvamai import SarvamAI
from sarvamai.requests.chat_completion_named_tool_choice import ChatCompletionNamedToolChoiceParams
from sarvamai.requests.chat_completion_request_message import ChatCompletionRequestMessageParams
from sarvamai.requests.chat_completion_tool import ChatCompletionToolParams
from sarvamai.types.choice import Choice
from sarvamai.types.create_chat_completion_v2response import CreateChatCompletionV2Response

from ..settings import Settings


class ModelSummary(BaseModel):
    model_config = ConfigDict(strict=True)
    id: str = Field(pattern=r"^[a-zA-Z0-9_.:-]{1,96}$")
    supports_tools: bool | None = None
    supports_image_input: bool | None = None


class ModelList(BaseModel):
    data: list[ModelSummary] = Field(min_length=1)


def list_models(client: httpx.Client) -> list[ModelSummary]:
    """The public catalogue requires no subscription header."""
    response = client.get("https://api.sarvam.ai/v2/models", follow_redirects=False)
    response.raise_for_status()
    return ModelList.model_validate_json(response.content).data


class SarvamChat:
    def __init__(self, settings: Settings, client: httpx.Client, *, max_calls: int):
        key = settings.sarvam_api_key.get_secret_value().strip()
        if not key or max_calls <= 0:
            raise ValueError("Missing key or disabled budget")
        self._sdk = SarvamAI(api_subscription_key=key, httpx_client=client)
        self._model = settings.sarvam_chat_model
        self._remaining = max_calls
        self.events: list[dict[str, str | int | None]] = []

    def complete(
        self,
        messages: list[ChatCompletionRequestMessageParams],
        *,
        tools: list[ChatCompletionToolParams] | None = None,
        tool_choice: ChatCompletionNamedToolChoiceParams | Literal["none", "auto"] | None = None,
    ) -> Choice:
        if self._remaining <= 0:
            raise ValueError("Request cap reached")
        self._remaining -= 1
        result = self._sdk.chat.completions_v2(
            model=self._model,
            messages=messages,
            tools=tools,
            tool_choice=tool_choice,
            stream=False,
            reasoning_effort=None,
            max_tokens=128,
            request_options={"max_retries": 0},
        )
        if (
            not isinstance(result, CreateChatCompletionV2Response)
            or result.model != self._model
            or len(result.choices) != 1
        ):
            raise ValueError("Unexpected response")
        self.events.append(
            {
                "id": result.id if re.fullmatch("[A-Za-z0-9_-]{1,128}", result.id) else None,
                "tokens": result.usage.total_tokens if result.usage else None,
            }
        )
        return result.choices[0]
