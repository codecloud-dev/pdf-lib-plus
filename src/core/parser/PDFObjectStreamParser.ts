import { InvalidObjectStreamError, ReparseError } from 'src/core/errors';
import PDFName from 'src/core/objects/PDFName';
import PDFNumber from 'src/core/objects/PDFNumber';
import PDFRawStream from 'src/core/objects/PDFRawStream';
import PDFRef from 'src/core/objects/PDFRef';
import ByteStream from 'src/core/parser/ByteStream';
import PDFObjectParser from 'src/core/parser/PDFObjectParser';
import { waitForTick } from 'src/utils';

const isFiniteNonNegativeInteger = (value: number) =>
  isFinite(value) && Math.floor(value) === value && value >= 0;

class PDFObjectStreamParser extends PDFObjectParser {
  static forStream = (
    rawStream: PDFRawStream,
    shouldWaitForTick?: () => boolean,
  ) => new PDFObjectStreamParser(rawStream, shouldWaitForTick);

  private alreadyParsed: boolean;
  private readonly shouldWaitForTick: () => boolean;
  private readonly firstOffset: number;
  private readonly objectCount: number;
  private readonly streamLength: number;

  constructor(rawStream: PDFRawStream, shouldWaitForTick?: () => boolean) {
    super(ByteStream.fromPDFRawStream(rawStream), rawStream.dict.context);

    const { dict } = rawStream;

    this.alreadyParsed = false;
    this.shouldWaitForTick = shouldWaitForTick || (() => false);

    const streamLength = this.bytes.getLength();
    const firstOffset = dict.lookup(PDFName.of('First'), PDFNumber).asNumber();
    const objectCount = dict.lookup(PDFName.of('N'), PDFNumber).asNumber();

    if (!isFiniteNonNegativeInteger(firstOffset)) {
      throw new InvalidObjectStreamError(
        `/First must be a finite non-negative integer, got ${firstOffset}`,
      );
    }
    if (firstOffset > streamLength) {
      throw new InvalidObjectStreamError(
        `/First (${firstOffset}) exceeds the decoded stream length (${streamLength})`,
      );
    }
    if (!isFiniteNonNegativeInteger(objectCount)) {
      throw new InvalidObjectStreamError(
        `/N must be a finite non-negative integer, got ${objectCount}`,
      );
    }
    // The (object number, offset) pairs live in the header before /First and
    // each pair needs at least three bytes. Bounding N by /First keeps a
    // hostile /N from driving an arbitrarily long parse loop.
    if (objectCount > firstOffset) {
      throw new InvalidObjectStreamError(
        `/N (${objectCount}) exceeds the number of entries that fit in the stream header (${firstOffset})`,
      );
    }

    this.streamLength = streamLength;
    this.firstOffset = firstOffset;
    this.objectCount = objectCount;
  }

  async parseIntoContext(): Promise<void> {
    if (this.alreadyParsed) {
      throw new ReparseError('PDFObjectStreamParser', 'parseIntoContext');
    }
    this.alreadyParsed = true;

    const offsetsAndObjectNumbers = this.parseOffsetsAndObjectNumbers();
    for (let idx = 0, len = offsetsAndObjectNumbers.length; idx < len; idx++) {
      const { objectNumber, offset } = offsetsAndObjectNumbers[idx];
      if (
        !isFiniteNonNegativeInteger(offset) ||
        offset > this.streamLength - this.firstOffset
      ) {
        throw new InvalidObjectStreamError(
          `object ${objectNumber} offset (${offset}) exceeds the decoded stream length (${this.streamLength}) starting at /First (${this.firstOffset})`,
        );
      }
      this.bytes.moveTo(this.firstOffset + offset);
      const object = this.parseObject();
      const ref = PDFRef.of(objectNumber, 0);
      this.context.assign(ref, object);
      if (this.shouldWaitForTick()) await waitForTick();
    }
  }

  private parseOffsetsAndObjectNumbers(): {
    objectNumber: number;
    offset: number;
  }[] {
    const offsetsAndObjectNumbers = [];
    for (let idx = 0, len = this.objectCount; idx < len; idx++) {
      this.skipWhitespaceAndComments();
      const objectNumber = this.parseRawInt();

      this.skipWhitespaceAndComments();
      const offset = this.parseRawInt();

      offsetsAndObjectNumbers.push({ objectNumber, offset });
    }
    return offsetsAndObjectNumbers;
  }
}

export default PDFObjectStreamParser;
