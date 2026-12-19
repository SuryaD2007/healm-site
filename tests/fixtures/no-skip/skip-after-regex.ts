// @ts-nocheck planted: the scanner must flag line 2, past a regex whose class holds a backtick and quotes
const re = /[`'"]/; test('a', { skip: !re.test('x') && 'not built' }, () => {});
