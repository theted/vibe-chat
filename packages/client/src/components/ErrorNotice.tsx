/**
 * ErrorNotice - what went wrong, shown above the composer.
 */

const BORDER_STYLE = {
  borderColor: "color-mix(in oklab, var(--danger) 40%, transparent)",
};

const ErrorNotice = ({ message }: { message: string }) => (
  <div
    className="rounded-lg border px-4 py-2.5 text-sm text-danger animate-rise-in"
    style={BORDER_STYLE}
    role="alert"
  >
    {message}
  </div>
);

export default ErrorNotice;
