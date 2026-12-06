import fs from 'fs';

import DecodeStream from 'src/core/streams/DecodeStream';
import RunLengthStream from 'src/core/streams/RunLengthStream';
import Stream from 'src/core/streams/Stream';

const DIR = `tests/core/streams/data/runlength`;
const FILES = ['1', '2', '3', '4', '5'];

describe(`RunLengthStream`, () => {
  FILES.forEach((file) => {
    it(`can decode run length encoded data (${file})`, () => {
      const encoded = new Uint8Array(fs.readFileSync(`${DIR}/${file}.encoded`));
      const decoded = new Uint8Array(fs.readFileSync(`${DIR}/${file}.decoded`));

      const stream = new RunLengthStream(new Stream(encoded));

      expect(stream.decode()).toEqual(decoded);
    });
  });

  it(`rejects a decompression bomb that exceeds the buffer limit`, () => {
    // Each [129, 0x41] pair expands to 128 bytes. ~1.3 MiB of encoded data
    // expands to 80 MiB: above the new 64 MiB limit but well below the old
    // 1 GiB limit, so this test fails against the unfixed implementation.
    const blocks = (80 * 1024 * 1024) / 128;
    expect(DecodeStream.maxBufferLength).toBeLessThan(blocks * 128);
    const encoded = new Uint8Array(blocks * 2);
    for (let idx = 0; idx < blocks; idx++) {
      encoded[idx * 2] = 129;
      encoded[idx * 2 + 1] = 0x41;
    }

    const stream = new RunLengthStream(new Stream(encoded));
    expect(() => stream.decode()).toThrow(/too large/);
  });
});
