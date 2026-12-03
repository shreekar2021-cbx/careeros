import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { MAX_CUSTOM_TAG_LENGTH } from './onboardingHelpers';

const MIN_SHORTCUT_DIGIT = 1;
const MAX_SHORTCUT_DIGIT = 9;

export function getStepAriaIds(stepIndex: number, validationError: string | null) {
  const subtitleId = `onboarding-step-${stepIndex}-subtitle`;
  const errorId = `onboarding-step-${stepIndex}-error`;
  return {
    subtitleId,
    errorId,
    describedBy: validationError ? `${subtitleId} ${errorId}` : subtitleId,
  };
}

export function handleEnterAdvance(
  event: KeyboardEvent<HTMLInputElement>,
  onAdvance: () => void,
): void {
  if (!event.nativeEvent.isComposing && event.key === 'Enter') {
    event.preventDefault();
    onAdvance();
  }
}

interface StepFieldsetProps {
  stepIndex: number;
  title: string;
  subtitle: string;
  validationError: string | null;
  onNumericShortcut?: (optionIndex: number) => void;
  children: ReactNode;
}

export function StepFieldset({
  stepIndex,
  title,
  subtitle,
  validationError,
  onNumericShortcut,
  children,
}: StepFieldsetProps) {
  const { subtitleId, errorId, describedBy } = getStepAriaIds(stepIndex, validationError);

  const handleFieldsetKeyDown = (event: KeyboardEvent<HTMLFieldSetElement>) => {
    if (!onNumericShortcut || event.nativeEvent.isComposing) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    // Restrict 1-9 numeric shortcuts strictly to single-select questions when not typing in text fields.
    if (event.target instanceof HTMLTextAreaElement) return;
    if (
      event.target instanceof HTMLInputElement &&
      event.target.type !== 'radio' &&
      event.target.type !== 'checkbox'
    ) {
      return;
    }

    const digit = Number.parseInt(event.key, 10);
    if (Number.isNaN(digit) || digit < MIN_SHORTCUT_DIGIT || digit > MAX_SHORTCUT_DIGIT) return;
    event.preventDefault();
    onNumericShortcut(digit - 1);
  };

  return (
    <fieldset
      className="q-fieldset"
      aria-describedby={describedBy}
      aria-invalid={Boolean(validationError)}
      onKeyDown={onNumericShortcut ? handleFieldsetKeyDown : undefined}
    >
      <legend className="q-legend">
        <h1
          id="onboarding-question-heading"
          data-route-heading="true"
          tabIndex={-1}
          className="q-title"
        >
          {title}
        </h1>
      </legend>
      <p id={subtitleId} className="q-subtitle">
        {subtitle}
      </p>

      {children}

      {validationError && (
        <p id={errorId} className="q-error" role="alert">
          {validationError}
        </p>
      )}
    </fieldset>
  );
}

export interface RadioChoiceItem<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

interface SingleChoiceOptionListProps<T extends string> {
  name: string;
  options: readonly RadioChoiceItem<T>[];
  selectedValue: T | null;
  layout?: 'list' | 'grid';
  compact?: boolean;
  inlineBody?: boolean;
  onSelect: (item: RadioChoiceItem<T>) => void;
  onRequestAdvance: () => void;
}

export function SingleChoiceOptionList<T extends string>({
  name,
  options,
  selectedValue,
  layout = 'list',
  compact = false,
  inlineBody = false,
  onSelect,
  onRequestAdvance,
}: SingleChoiceOptionListProps<T>) {
  const containerClass = layout === 'grid' ? 'q-option-grid' : 'q-option-list';
  const rowBaseClass = compact ? 'q-row q-row--compact' : 'q-row';
  const bodyClass = inlineBody ? 'q-row__body q-row__body--inline' : 'q-row__body';

  return (
    <div className={containerClass}>
      {options.map((option, index) => {
        const checked = selectedValue === option.value;
        return (
          <label
            key={option.value}
            className={`${rowBaseClass}${checked ? ' q-row--selected' : ''}`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              onChange={() => onSelect(option)}
              onKeyDown={(event) => handleEnterAdvance(event, onRequestAdvance)}
              className="sr-only"
            />
            <span className="q-row__index">{index + 1}</span>
            <span className={bodyClass}>
              <span className="q-row__label">{option.label}</span>
              {option.hint && <span className="q-row__hint">{option.hint}</span>}
            </span>
            <span className="q-row__indicator" aria-hidden="true" />
          </label>
        );
      })}
    </div>
  );
}

interface FollowupTextFieldProps {
  id: string;
  label: string;
  optionalTag?: string;
  value: string;
  placeholder: string;
  maxLength: number;
  errorId?: string;
  hasValidationError?: boolean;
  onChange: (value: string) => void;
  onRequestAdvance: () => void;
}

export function FollowupTextField({
  id,
  label,
  optionalTag,
  value,
  placeholder,
  maxLength,
  errorId,
  hasValidationError = false,
  onChange,
  onRequestAdvance,
}: FollowupTextFieldProps) {
  return (
    <div className="q-followup">
      <label htmlFor={id} className="q-input-label">
        {label}
        {optionalTag ? (
          <>
            {' '}
            <span className="q-optional-tag">{optionalTag}</span>
          </>
        ) : null}
      </label>
      <input
        id={id}
        type="text"
        className="q-input"
        value={value}
        aria-describedby={hasValidationError && errorId ? errorId : undefined}
        aria-invalid={errorId ? Boolean(hasValidationError) : undefined}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => handleEnterAdvance(event, onRequestAdvance)}
        placeholder={placeholder}
        maxLength={maxLength}
      />
    </div>
  );
}

interface TagSelectionGridProps {
  suggestions: readonly string[];
  isSuggestionSelected: (suggestion: string) => boolean;
  onToggleSuggestion: (suggestion: string) => void;
  customItems: readonly string[];
  showCustomItems?: boolean;
  getRemoveLabel: (item: string) => string;
  onRemoveCustom: (item: string) => void;
  inputId: string;
  inputSrLabel: string;
  pendingValue: string;
  placeholder: string;
  onChangePending: (value: string) => void;
  onAddPending: () => void;
}

export function TagSelectionGrid({
  suggestions,
  isSuggestionSelected,
  onToggleSuggestion,
  customItems,
  showCustomItems = true,
  getRemoveLabel,
  onRemoveCustom,
  inputId,
  inputSrLabel,
  pendingValue,
  placeholder,
  onChangePending,
  onAddPending,
}: TagSelectionGridProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <>
      <div className="q-tag-grid">
        {suggestions.map((item) => {
          const checked = isSuggestionSelected(item);
          return (
            <label
              key={item}
              className={`q-tag${checked ? ' q-tag--selected' : ''}`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleSuggestion(item)}
                className="sr-only"
              />
              <span className="q-tag__check" aria-hidden="true" />
              <span className="q-tag__text">{item}</span>
            </label>
          );
        })}

        {showCustomItems &&
          customItems.map((customItem) => (
            <button
              key={customItem}
              type="button"
              className="q-tag q-tag--selected q-tag--custom"
              onClick={() => {
                onRemoveCustom(customItem);
                inputRef.current?.focus();
              }}
              aria-label={getRemoveLabel(customItem)}
            >
              <span className="q-tag__check" aria-hidden="true" />
              <span className="q-tag__text">{customItem}</span>
              <span className="q-tag__remove" aria-hidden="true">
                ×
              </span>
            </button>
          ))}
      </div>

      <div className="q-add-row">
        <label htmlFor={inputId} className="sr-only">
          {inputSrLabel}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          className="q-input"
          value={pendingValue}
          onChange={(event) => onChangePending(event.target.value)}
          onKeyDown={(event) => handleEnterAdvance(event, onAddPending)}
          placeholder={placeholder}
          maxLength={MAX_CUSTOM_TAG_LENGTH}
        />
        <button
          type="button"
          className="q-add-button"
          onClick={onAddPending}
          disabled={pendingValue.trim().length === 0}
        >
          Add
        </button>
      </div>
    </>
  );
}
