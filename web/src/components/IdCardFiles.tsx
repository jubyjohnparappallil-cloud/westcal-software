/** One ID card design with both PDF and Word downloads. */
export function IdCardFiles({
  name,
  onPdf,
  onWord,
}: {
  name: string;
  onPdf: () => void;
  onWord: () => void;
}) {
  return (
    <span className="id-card-files">
      <span className="id-card-files-name">{name}</span>
      <button type="button" className="btn sm dark" onClick={onPdf}>
        PDF
      </button>
      <button type="button" className="btn sm sec" onClick={onWord}>
        Word
      </button>
    </span>
  );
}
