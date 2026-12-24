import { useState, type FormEvent } from 'react';
import { CODE_LENGTH, isCode, normalizeCode } from '../../../server/protocol';
import { unlockAudio } from '../../audio/sfx';
import { enterFullscreen } from '../../hooks/fullscreen';
import { navigate } from '../../hooks/useHashRoute';
import './setup.css';

/** Resuming audio can hang on devices with no sound output, so don't wait for it forever. */
const UNLOCK_WAIT_MS = 400;

interface JoinFormProps {
  autoFocus?: boolean;
  /** TV-sized, for the display's own join screen. */
  large?: boolean;
}

/** Turns this device into the display for the host with the entered code. */
export function JoinForm({ autoFocus, large }: JoinFormProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!isCode(code)) {
      setError(true);
      return;
    }
    // Submitting is a user gesture, the one moment browsers allow both of these.
    enterFullscreen();
    await Promise.race([unlockAudio(), new Promise((resolve) => setTimeout(resolve, UNLOCK_WAIT_MS))]);
    navigate('board', { code });
  }

  return (
    <form className={`setup-join${large ? ' setup-join--large' : ''}`} onSubmit={submit} noValidate>
      <div className="setup-join__row">
        <input
          className={`ui-input setup-join__input${error ? ' ui-input--invalid' : ''}`}
          value={code}
          onChange={(e) => {
            setCode(normalizeCode(e.target.value));
            setError(false);
          }}
          placeholder={'•'.repeat(CODE_LENGTH)}
          aria-label="Host’s code"
          aria-invalid={error}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          autoFocus={autoFocus}
        />
        <button type="submit" className={`ui-btn ui-btn--primary${large ? ' ui-btn--lg' : ''}`}>
          Connect
        </button>
      </div>
      {error && (
        <p className="setup-error" role="alert">
          {code.length < CODE_LENGTH
            ? `Codes have ${CODE_LENGTH} letters.`
            : 'That can’t be a host’s code. Check it against the host screen.'}
        </p>
      )}
    </form>
  );
}
