// Accessible names for links and buttons (src/lib/names.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkNames } from '../src/lib/names.ts';

const problems = (html: string) => checkNames('p.html', html).map((f) => f.problem);

test('visible text names a link and a button', () => {
  assert.deepEqual(problems('<a href="/x">Support</a><button>Send</button>'), []);
});
test('whitespace-only and aria-hidden text do not count', () => {
  assert.equal(problems('<a href="/x">  \n </a>').length, 1);
  assert.equal(problems('<button><span aria-hidden="true">X</span></button>').length, 1);
  assert.deepEqual(problems('<button><span aria-hidden="true">X</span> Close</button>'), []);
});
test('aria-label names it, blank aria-label does not', () => {
  assert.deepEqual(problems('<a href="/x" aria-label="Home"><svg></svg></a>'), []);
  assert.equal(problems('<a href="/x" aria-label="  "></a>').length, 1);
});
test('aria-labelledby needs an existing id with text', () => {
  assert.deepEqual(problems('<span id="l">Menu</span><button aria-labelledby="l"></button>'), []);
  assert.deepEqual(problems('<button aria-labelledby="nope"></button>'), ['aria-labelledby points at no existing text']);
  assert.equal(problems('<span id="e"> </span><button aria-labelledby="e"></button>').length, 1);
});
test('child img needs a non-empty alt', () => {
  assert.deepEqual(problems('<a href="/x"><img src="a.png" alt="Healm" width="1" height="1"></a>'), []);
  assert.equal(problems('<a href="/x"><img src="a.png" alt=""></a>').length, 1);
});
test('child svg needs a title or aria-label', () => {
  assert.deepEqual(problems('<button><svg><title>Close</title></svg></button>'), []);
  assert.deepEqual(problems('<button><svg aria-label="Close"></svg></button>'), []);
  assert.equal(problems('<button><svg><path d="M0"></path></svg></button>').length, 1);
});
test('title attribute alone is flagged with its own problem', () => {
  assert.deepEqual(problems('<a href="/x" title="Home"></a>'), ['only a title attribute, which is not an accessible name']);
});
test('role=button is checked; a without href is not', () => {
  assert.equal(problems('<div role="button"></div>').length, 1);
  assert.deepEqual(problems('<a name="x"></a>'), []);
});
test('vague link words are flagged in any case', () => {
  for (const w of ['click here', 'Here', 'READ MORE', 'Link']) {
    assert.match(problems(`<a href="/x">${w}</a>`)[0], /vague link name/);
  }
  assert.deepEqual(problems('<a href="/x">Read more about sleep</a>'), []);
});
test('a clean page has no findings', () => {
  assert.deepEqual(
    problems('<!doctype html><nav><a href="/a">About</a><a href="/b" aria-label="Support"><svg></svg></a></nav><button type="submit">Join</button>'),
    [],
  );
});
