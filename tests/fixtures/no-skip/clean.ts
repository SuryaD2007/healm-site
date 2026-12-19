// test.skip('x') and it.only( and xit( in a comment
/* describe.only( fit( { skip: true } */
const a = "test.skip('x')";
const b = 'xdescribe(';
const c = `fdescribe( ${1} { only: true }`;
const d = { skip: false, only: false, todo: false };
const skipped = 1, onlyOnce = 2;
const e = { skipped, onlyOnce, skipNext: false };
const f = [/it\.only\(/, /{ skip }/, /[`'"]/, skipped / onlyOnce / 2];
export { a, b, c, d, e, f };
