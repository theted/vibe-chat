/**
 * SystemMessage - a line from the room itself ("Ada joined"), centred between
 * two rules.
 */

const SystemMessage = ({ content }: { content: string }) => (
  <div className="flex items-center gap-3 px-4 py-5 sm:px-6 animate-fade-in">
    <span className="h-px flex-1 bg-line" aria-hidden="true" />
    <span className="max-w-[60ch] text-center font-display text-[13px] font-medium text-muted">
      {content}
    </span>
    <span className="h-px flex-1 bg-line" aria-hidden="true" />
  </div>
);

export default SystemMessage;
