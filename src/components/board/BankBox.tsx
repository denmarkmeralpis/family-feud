import { useAnimatedNumber } from './hooks';

export function BankBox({ label, bank }: { label: string; bank: number }) {
  const shown = useAnimatedNumber(bank, 600);
  return (
    <div className="board-bank">
      <div className="board-bank__label">{label}</div>
      <div className="board-bank__box">
        <span className="board-bank__value">{shown}</span>
      </div>
    </div>
  );
}
