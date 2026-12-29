import { breadReading } from './icons';

/** A slice of bread reading a book, with a line that says what is being done. */
export function Loader({ message }: { message: string }) {
  return (
    <div className="bk-loader" role="status">
      <div className="bk-loader-bread">
        <img src={breadReading} alt="" />
      </div>
      <p>{message}</p>
    </div>
  );
}
