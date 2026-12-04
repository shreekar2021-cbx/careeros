import { ArrowRightIcon } from '../BrandMark';
import type { ReadinessAssessmentQuiz } from '../../types/readiness';

interface ReadinessQuizViewProps {
  quiz: ReadinessAssessmentQuiz;
  answers: Partial<Record<string, number>>;
  evaluating: boolean;
  onSelectAnswer: (questionId: string, optionIndex: number) => void;
  onCancel: () => void;
  onSubmit: () => void;
}

export function ReadinessQuizView({
  quiz,
  answers,
  evaluating,
  onSelectAnswer,
  onCancel,
  onSubmit,
}: ReadinessQuizViewProps) {
  return (
    <div className="readiness-quiz">
      <div className="readiness-quiz__intro">
        <p className="career-detail-block__label">
          {quiz.disciplineLabel} · {quiz.questions.length} diagnostic scenarios
        </p>
        <p className="ws-subtitle">{quiz.instructions}</p>
      </div>

      <ol className="readiness-question-list">
        {quiz.questions.map((question, qIndex) => (
          <li key={question.id} className="readiness-question-card">
            <fieldset className="readiness-fieldset">
              <legend className="readiness-question-legend">
                <span className="readiness-question-meta">
                  0{qIndex + 1} · {question.topic}
                </span>
                <span className="readiness-question-prompt">
                  {question.prompt}
                </span>
              </legend>

              <div className="q-list q-list--compact">
                {question.options.map((optionText, optIndex) => {
                  const isSelected = answers[question.id] === optIndex;
                  return (
                    <button
                      key={optIndex}
                      type="button"
                      className={`q-row${isSelected ? ' q-row--selected' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() => onSelectAnswer(question.id, optIndex)}
                    >
                      <span
                        className="q-row__indicator q-row__indicator--radio"
                        aria-hidden="true"
                      />
                      <span className="q-row__label">{optionText}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>

      <div className="readiness-quiz__actions">
        <button
          type="button"
          className="nav-ghost-button"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className="cta-button cta-button--primary"
          onClick={onSubmit}
          disabled={evaluating}
        >
          <span>Evaluate Readiness & Skill Gaps</span>
          <span className="cta-button__arrow">
            <ArrowRightIcon />
          </span>
        </button>
      </div>
    </div>
  );
}
