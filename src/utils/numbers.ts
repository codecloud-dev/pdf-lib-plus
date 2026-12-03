// tslint:disable radix

/**
 * Converts a number to its string representation in decimal. This function
 * differs from simply converting a number to a string with `.toString()`
 * because this function's output string will **not** contain exponential
 * notation.
 *
 * Credit: https://stackoverflow.com/a/46545519
 */
export const numberToString = (num: number) => {
  const raw = String(num);

  // 纯十进制字符串展开：不通过 num *= 10**e 还原，避免 1e-7 这类数
  // 变成 0.00000009999999999999999 的浮点误差污染 PDF 内容流。
  const expMatch = /^(-?)(\d+)(?:\.(\d+))?e([+-])(\d+)$/.exec(raw);
  if (!expMatch) return raw;

  const [, sign, intPart, fracPart = '', expSign, expDigits] = expMatch;
  const exp = parseInt(expDigits, 10);

  if (expSign === '-') {
    // 例如 1e-7 / -3.403e-38：digits 去掉了原小数点，需把 fracPart 的位数
    // 一并计入右移量，否则 3.403e-38 会少一位 0。
    const digits = intPart + fracPart;
    const shift = exp + fracPart.length;
    const zeros = '0'.repeat(Math.max(0, shift - digits.length));
    const body = digits.length <= shift
      ? '0.' + zeros + digits
      : digits.slice(0, digits.length - shift) + '.' + digits.slice(digits.length - shift);
    return sign + body;
  }

  // 正指数沿用既有展开口径（e > 20 才展开），保持历史序列化契约不变。
  let e = exp;
  if (e <= 20) return raw;
  let n = num;
  e -= 20;
  n /= Math.pow(10, e);
  return n.toString() + new Array(e + 1).join('0');
};

export const sizeInBytes = (n: number) => Math.ceil(n.toString(2).length / 8);

/**
 * Converts a number into its constituent bytes and returns them as
 * a number[].
 *
 * Returns most significant byte as first element in array. It may be necessary
 * to call .reverse() to get the bits in the desired order.
 *
 * Example:
 *   bytesFor(0x02A41E) => [ 0b10, 0b10100100, 0b11110 ]
 *
 * Credit for algorithm: https://stackoverflow.com/a/1936865
 */
export const bytesFor = (n: number) => {
  const bytes = new Uint8Array(sizeInBytes(n));
  for (let i = 1; i <= bytes.length; i++) {
    bytes[i - 1] = n >> ((bytes.length - i) * 8);
  }
  return bytes;
};
