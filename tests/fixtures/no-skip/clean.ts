// test.skip('x') and it.only( and xit( in a comment
/* describe.only( fit( { skip: true } */
const a = "test.skip('x')";
const b = 'xdescribe(';
const c = `fdescribe( ${1} { only: true }`;
const d = { skip: false, only: false, todo: false };
export { a, b, c, d };
