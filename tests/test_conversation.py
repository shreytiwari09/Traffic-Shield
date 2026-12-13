"""Follow-up detection decides what retrieval searches on in multi-turn chats."""

from services.orchestration_service import conversation
from services.orchestration_service.conversation import is_follow_up, resolve_retrieval_query

HISTORY = [
    {"role": "user", "content": "What is the fine for not wearing a helmet?"},
    {"role": "assistant", "content": "Under Section 194D the fine is Rs. 1000."},
]


def test_first_turn_is_never_a_follow_up():
    assert not is_follow_up("what about at night?", [])


def test_continuations_are_resolved_against_last_user_turn():
    assert is_follow_up("what about at night?", HISTORY)
    assert resolve_retrieval_query("what is the fine for that?", HISTORY) == (
        "What is the fine for not wearing a helmet? what is the fine for that?"
    )


def test_self_contained_question_is_left_alone():
    q = "Can they seize my driving licence?"
    assert not is_follow_up(q, HISTORY)
    assert resolve_retrieval_query(q, HISTORY) == q


def test_assistant_text_is_never_folded_into_retrieval():
    assert "194D" not in resolve_retrieval_query("why?", HISTORY)


def test_each_chat_keeps_its_own_memory():
    conversation.append_turn("chat-a", "user", "helmet fine?")
    conversation.append_turn("chat-b", "user", "tint rules?")
    assert [m["content"] for m in conversation.get_history("chat-a")] == ["helmet fine?"]
    assert [m["content"] for m in conversation.get_history("chat-b")] == ["tint rules?"]
    conversation.reset("chat-a")
    assert conversation.get_history("chat-a") == []
    assert conversation.get_history("chat-b")


def test_history_is_capped():
    for i in range(conversation.MAX_TURNS + 3):
        conversation.append_turn("chat-long", "user", f"q{i}")
    history = conversation.get_history("chat-long")
    assert len(history) == conversation.MAX_TURNS
    assert history[-1]["content"] == f"q{conversation.MAX_TURNS + 2}"


def test_restore_never_overwrites_server_memory():
    conversation.append_turn("chat-r", "user", "redacted copy")
    assert conversation.restore("chat-r", [{"role": "user", "content": "raw copy"}]) == 0
    assert conversation.get_history("chat-r")[0]["content"] == "redacted copy"
    assert conversation.restore("chat-new", [{"role": "user", "content": "hello"}]) == 1
