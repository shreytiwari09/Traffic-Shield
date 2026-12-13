"""
Conversation memory for the Ask tab, plus the piece that makes RAG survive a
follow-up.

Two separate problems live here, and it is worth being clear that they are
separate:

1. THE MODEL needs the earlier turns, so "and if I refuse?" means something.
   That is just replaying prior user/assistant messages — solved by storing
   them and passing them to the provider.

2. RETRIEVAL needs the earlier turns too, and this is the part that silently
   breaks if you only solve (1). "What about at night?" embeds to nothing
   useful and alias-matches no entity, so vector search returns unrelated
   chunks and the graph matches nothing. The model then gets a correct
   conversation history alongside a context block about something else, and
   the hard rules make it refuse — or worse, it answers from the stale
   citations still visible in its own previous reply. So the retrieval query
   is resolved against the conversation before it is used.

Why the store is server-side rather than the client posting its transcript:
the live pipeline view streams over SSE, which is a GET (EventSource cannot
send a body). A full transcript in a query string hits URL length limits after
a few turns. The client sends an opaque conversation_id instead.

Storage is LangGraph: each chat is one thread (thread_id = conversation_id) and
its turns are the thread's state, checkpointed to SQLite. A chat therefore keeps
its own memory, separate from every other chat, across service restarts, until
the user deletes it. Only the guardrail-redacted question is ever written.
LangGraph is used for memory only; the RAG pipeline itself is in routes.py.
"""

import re
import sqlite3
from pathlib import Path
from typing import TypedDict

from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import END, START, StateGraph

from services.shared.settings import settings

# Turns replayed to the model (user+assistant each count as one). Beyond this
# the oldest are dropped: on a CPU-only host every extra token is real latency
# (~25 tok/s prompt ingestion), and a roadside legal question rarely depends
# on something said ten turns ago.
MAX_TURNS = 12


class ChatState(TypedDict):
    messages: list[dict]


def _build():
    path = settings.chat_db_path
    if path != ":memory:":
        Path(path).parent.mkdir(parents=True, exist_ok=True)
    saver = SqliteSaver(sqlite3.connect(path, check_same_thread=False))
    saver.setup()
    builder = StateGraph(ChatState)
    builder.add_node("remember", lambda state: {"messages": state["messages"][-MAX_TURNS:]})
    builder.add_edge(START, "remember")
    builder.add_edge("remember", END)
    return builder.compile(checkpointer=saver), saver


_graph, _saver = _build()


def _thread(conversation_id: str) -> dict:
    return {"configurable": {"thread_id": conversation_id}}


def get_history(conversation_id: str | None) -> list[dict]:
    """Prior turns of this chat, oldest first. Empty for an unknown/absent id."""
    if not conversation_id:
        return []
    return list(_graph.get_state(_thread(conversation_id)).values.get("messages", []))


def _write(conversation_id: str, messages: list[dict]) -> None:
    # One checkpoint per chat: LangGraph would otherwise keep a copy of the
    # whole history for every step of every turn, and the file only ever grows.
    _saver.delete_thread(conversation_id)
    _graph.invoke({"messages": messages}, _thread(conversation_id), durability="exit")


def append_turn(conversation_id: str | None, role: str, content: str) -> None:
    if not conversation_id or not content:
        return
    _write(conversation_id, get_history(conversation_id) + [{"role": role, "content": content}])


def reset(conversation_id: str | None) -> None:
    if conversation_id:
        _saver.delete_thread(conversation_id)


def restore(conversation_id: str, messages: list[dict]) -> int:
    """Rebuild a chat the browser still lists but this store no longer has
    (database deleted, or a chat from before memory was persisted).

    Never overwrites existing memory: the server's copy holds redacted text,
    the browser's holds what the user actually typed. Returns turns restored.
    """
    if get_history(conversation_id):
        return 0
    clean = [
        {"role": m["role"], "content": m["content"]}
        for m in messages
        if m.get("role") in ("user", "assistant") and m.get("content")
    ][-MAX_TURNS:]
    if clean:
        _write(conversation_id, clean)
    return len(clean)


# ---------------------------------------------------------------------------
# Follow-up resolution
# ---------------------------------------------------------------------------

# Openers that are only ever continuations of something already said.
#
# Deliberately excludes "can they" / "do they" / "will they" and friends, even
# though they LOOK like continuations. In this domain they are the single most
# natural way to phrase a fully self-contained question — "Can they seize my
# licence?", "Can they fine me?" — so treating them as follow-ups fired on
# most ordinary questions and prepended the previous one to nearly every
# retrieval. A rewrite that triggers almost always is not a rewrite, it is a
# blanket dilution of the embedding.
_FOLLOW_UP_OPENERS = (
    "what about", "how about", "and if", "and what", "and can", "and is",
    "and do", "and the", "and then", "but what", "but if", "but can", "but the",
    "what if", "then what", "so can", "so what", "so is", "so do",
    "why", "why not", "how so", "and", "but", "so", "ok", "okay",
    "also", "then", "what else", "anything else", "what next", "after that",
)

# Weak back-references: suggestive, but only decisive when the message carries
# no concrete legal noun of its own.
#
# Third-person pronouns are NOT here. "they"/"he" in this app overwhelmingly
# mean "the police officer" generically rather than pointing at an earlier
# turn, so counting them as back-references misclassified self-contained
# questions constantly.
_ANAPHORA = re.compile(r"\b(it|its|there|above|earlier|instead|otherwise)\b", re.IGNORECASE)

# Demonstratives are a much stronger signal: they point at a specific thing
# already named. "What is the fine for that?" carries a real legal noun
# ("fine") and is still meaningless on its own, so these override the
# standalone-noun test below rather than deferring to it.
_DEMONSTRATIVE = re.compile(r"\b(that|this|those|these|the same)\b", re.IGNORECASE)

# A message this short is almost never self-contained.
_SHORT_MESSAGE_WORDS = 6

# Concrete legal nouns. If the user names one of these, the message can stand
# on its own for retrieval even if it also contains a pronoun — "can they seize
# my licence?" needs no rewriting, "can they do that?" does.
_STANDALONE_NOUNS = re.compile(
    r"\b(licence|license|dl|rc|registration|insurance|puc|pollution|permit|"
    r"fitness|helmet|seat ?belt|seatbelt|tint|challan|fine|penalty|arrest|"
    r"seiz\w*|impound\w*|tow\w*|breath\w*|alcohol|drunk|speed\w*|signal|"
    r"zebra|parking|number plate|numberplate|hsrp|fir|court|bail|"
    r"vehicle|car|bike|motorcycle|scooter|truck|documents?|papers?|"
    r"section|rule|act|officer|police|constable|inspector)\b",
    re.IGNORECASE,
)


def is_follow_up(message: str, history: list[dict]) -> bool:
    """Whether this message needs earlier turns to be retrievable at all.

    Deliberately a heuristic and not an LLM call: on this project's CPU-only
    Ollama path one extra generation is ~175s, which would more than double
    the wait for every follow-up. The failure modes are both cheap — a false
    positive just prepends the previous question to the embedding text (mild
    dilution, usually still correct), and a false negative degrades to exactly
    the old single-turn behavior.
    """
    if not history:
        return False

    text = message.strip().lower()
    if not text:
        return False

    # 1. An explicit continuation word. Unambiguous — "and if I refuse?"
    if text.startswith(_FOLLOW_UP_OPENERS):
        return True

    # 2. Points at something already named. Decisive even when the message
    #    does carry a legal noun: "what is the fine for that?" mentions a fine
    #    and is still unanswerable without knowing what "that" was.
    if _DEMONSTRATIVE.search(text):
        return True

    # 3. Otherwise a concrete legal noun makes the message self-contained,
    #    however short. "Can they seize my licence?" needs no earlier turn.
    if _STANDALONE_NOUNS.search(text):
        return False

    # 4. No legal noun to search on at all — too short to stand alone, or
    #    leaning on a weak back-reference. "for how long?", "why?"
    return len(text.split()) <= _SHORT_MESSAGE_WORDS or bool(_ANAPHORA.search(text))


def resolve_retrieval_query(message: str, history: list[dict]) -> str:
    """The text retrieval should actually search on for this turn.

    Returns `message` unchanged unless it is a follow-up, in which case the
    most recent USER turn is prepended. Only the last user turn, not the whole
    transcript: the retrieval query is embedded, and averaging in several
    turns' worth of unrelated text pulls the vector toward the conversation's
    centroid instead of what was just asked — which surfaced as the FIRST
    question's chunks being returned for every later turn.

    The assistant's own replies are never folded in: they contain the section
    numbers it already cited, so including them makes retrieval self-confirming
    — it would keep re-fetching whatever was cited before and the grounding
    check would rubber-stamp it.
    """
    if not is_follow_up(message, history):
        return message

    last_user = next(
        (m["content"] for m in reversed(history) if m.get("role") == "user"),
        None,
    )
    if not last_user:
        return message
    return f"{last_user.strip()} {message.strip()}"
