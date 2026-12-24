export function Toast({ message }) {
  return (
    <div id="toast" role="status" aria-live="polite">
      {message ? <div>{message}</div> : null}
    </div>
  );
}
