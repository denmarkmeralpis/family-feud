import { useInstallOption } from '../../pwa';

/** Offers to install the app, or says how on browsers that have no prompt for it. */
export function InstallApp() {
  const option = useInstallOption();
  switch (option.kind) {
    case 'prompt':
      return (
        <button type="button" className="ui-btn setup-links__btn" onClick={option.install}>
          Install app
        </button>
      );
    case 'ios':
      return (
        <p className="setup-links__note ui-muted">
          <b>Install the app:</b> tap Share, then <b>Add to Home Screen</b>. Start your game from there, because the
          installed app doesn’t share games with this browser.
        </p>
      );
    case 'needs-https':
      return (
        <p className="setup-links__note ui-muted">
          <b>Want this as an app?</b> Open it at an https address. Your browser can’t install it from this one.
        </p>
      );
    case 'none':
      return null;
  }
}
