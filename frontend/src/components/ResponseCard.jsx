import { useState } from 'react'
import { citedIn } from './citations'
import renderAnswer from './renderAnswer'
import { sendFeedback } from '../api'

const CONFIDENCE_LABEL = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence: weak match',
  none: 'No official source found',
}

// LLMOps feedback loop. Shown only for answers that went through the model
// (a guardrail refusal has no model answer to rate).
function FeedbackBar({ result }) {
  const [state, setState] = useState('idle') // idle | sending | sent | error
  const [rating, setRating] = useState(null)
  const [comment, setComment] = useState('')

  async function submit(nextRating, withComment = '') {
    setRating(nextRating)
    setState('sending')
    try {
      await sendFeedback({
        request_id: result.request_id,
        rating: nextRating,
        comment: withComment || null,
        question: result.question || result.retrieval_query || '',
        answer: result.answer,
        provider: result.provider,
        model: result.model,
        prompt_version: result.prompt_version,
        conversation_id: result.conversation_id,
        cited_sections: (result.citations || []).map((c) => c.section).filter(Boolean),
        grounding_unverified: result.grounding?.unverified_claims ?? null,
      })
      setState('sent')
    } catch (err) {
      console.error('feedback failed', err)
      setState('error')
    }
  }

  if (state === 'sent') {
    return <p className="feedback-bar muted">Thanks: feedback recorded{rating === 'down' ? ' and queued for review' : ''}.</p>
  }

  return (
    <div className="feedback-bar">
      <span className="muted">Was this answer useful?</span>
      <button className="ghost" disabled={state === 'sending'} onClick={() => submit('up')}>Yes</button>
      <button className="ghost" disabled={state === 'sending'} onClick={() => setRating('down')}>No</button>
      {rating === 'down' && (
        <>
          <input
            className="feedback-comment"
            placeholder="What was wrong? (optional)"
            value={comment}
            maxLength={1000}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submit('down', comment) }}
          />
          <button className="ghost" disabled={state === 'sending'} onClick={() => submit('down', comment)}>Send</button>
        </>
      )}
      {state === 'error' && <span className="feedback-error">Could not send: try again.</span>}
    </div>
  )
}

export default function ResponseCard({ result, onOpenSource }) {
  const { answer, citations, provider, model, confidence, context, used_context, matched_entities, grounding } = result
  const cited = citedIn(answer, citations)
  const unverified = grounding?.unverified_claims > 0

  return (
    <div className="response-card">
      {unverified && (
        <div className="error-box answer-warning">
          This answer states {grounding.unverified_claims === 1 ? 'a claim' : `${grounding.unverified_claims} claims`} not
          found in the cited sources
          {grounding.unverified_sections.length > 0 && (
            <>: Section{grounding.unverified_sections.length > 1 ? 's' : ''} {grounding.unverified_sections.join(', ')}</>
          )}
          {grounding.unverified_amounts.length > 0 && <>, ₹{grounding.unverified_amounts.join(', ₹')}</>}
          . Check these before relying on them.
        </div>
      )}

      <div className="answer-text">{renderAnswer(answer)}</div>

      {cited.length > 0 && (
        <div className="citations">
          {cited.map((c) => (
            <button type="button" className="citation-chip" key={c.index} onClick={() => onOpenSource(c.index)}>
              <b>Section {c.section}</b> {c.act}
            </button>
          ))}
        </div>
      )}

      <div className="answer-status">
        {grounding?.total_claims > 0 && !unverified && (
          <span className="grounding-ok">Checked against the source: {grounding.verified_claims} of {grounding.total_claims} claims</span>
        )}
        {(cited.length > 0 || confidence === 'none') && <span>{CONFIDENCE_LABEL[confidence]}</span>}
        {!used_context && <span className="grounding-warn">No retrieval used</span>}
        {cited.length === 0 && context?.length > 0 && (
          <button type="button" className="ghost" onClick={() => onOpenSource(0)}>
            See the {context.length} sections that were searched
          </button>
        )}
      </div>

      <div className="answer-foot">
        {result.request_id && model !== 'guardrail-regex' && <FeedbackBar result={result} />}
        <details className="answer-details">
          <summary>Details</summary>
          <p>Model: {provider}, {model}</p>
          {result.prompt_version && <p>Prompt: {result.prompt_version}</p>}
          {matched_entities?.length > 0 && <p>Graph-matched concepts: {matched_entities.join(', ')}</p>}
          <p>Jurisdiction: Haryana</p>
        </details>
      </div>
    </div>
  )
}
