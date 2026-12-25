#!/bin/sh
# Checks that every relative markdown link in docs/*.md, CLAUDE.md and README.md points at a file in the repo.
#
#   sh scripts/check-doc-links.sh                 check this repo (root = parent of scripts/)
#   sh scripts/check-doc-links.sh ROOT ALLOWFILE  check a fixture root with that allow file
#   sh scripts/check-doc-links.sh --self-test     run the cases in scripts/fixtures/doc-links/
#
# Failures print `file:line: [rule] what`. Rules:
#   [broken-link]  a relative link whose target does not exist
#   [stale-allow]  an allow-list entry whose link is no longer broken, or no longer exists
#   [bad-allow]    an allow-list line that is malformed or has no reason
# Exit 0 only when there are no failures.
#
# Skipped: any URI scheme (http, https, mailto, tel ...), anchor-only targets, fenced code blocks (``` and ~~~)
# and inline code spans. Titles, <...> targets and trailing slashes are handled; #fragment and ?query are cut off.
#
# The allow list (scripts/doc-links-allow.txt) shrinks only: one entry per line, `file -> target # reason`.
# Blank lines and lines starting with # are ignored. Link targets are only ever data here: every expansion is
# quoted, nothing is evaluated.

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd) || exit 2
SELF="$SCRIPT_DIR/check-doc-links.sh"
TAB=$(printf '\t')

# Prints `line<TAB>target` for every inline link outside code, reading one markdown file on stdin.
AWK_LINKS='
function spaces(n,   s) { s = ""; while (n-- > 0) s = s " "; return s }
function strip_code(s,   out, i, n, c, r, j, m, found) {
  out = ""; n = length(s); i = 1
  while (i <= n) {
    c = substr(s, i, 1)
    if (c == "\\") { out = out substr(s, i, 2); i += 2; continue }
    if (c != "`") { out = out c; i++; continue }
    r = 0
    while (substr(s, i + r, 1) == "`") r++
    j = i + r; found = 0
    while (j <= n) {
      if (substr(s, j, 1) == "`") {
        m = 0
        while (substr(s, j + m, 1) == "`") m++
        if (m == r) { found = 1; break }
        j += m
      } else j++
    }
    if (found) { out = out spaces(j + r - i); i = j + r }
    else { out = out substr(s, i, r); i += r }
  }
  return out
}
function fence_info(line,   t, c, r) {
  t = line; sub(/^[ \t]+/, "", t); c = substr(t, 1, 1)
  F_CH = ""; F_LEN = 0; F_REST = ""
  if (c == "`" || c == "~") {
    r = 0
    while (substr(t, 1 + r, 1) == c) r++
    if (r >= 3) {
      F_REST = substr(t, 1 + r)
      if (!(c == "`" && index(F_REST, "`") > 0)) { F_CH = c; F_LEN = r }
    }
  }
}
function parse_dest(d,   i, n, c, depth, t, e) {
  sub(/^[ \t]+/, "", d)
  if (substr(d, 1, 1) == "<") {
    e = index(d, ">")
    if (e == 0) return ""
    return substr(d, 2, e - 2)
  }
  n = length(d); depth = 0; t = ""
  for (i = 1; i <= n; i++) {
    c = substr(d, i, 1)
    if (c == " " || c == "\t") break
    if (c == "(") depth++
    else if (c == ")") { if (depth == 0) break; depth-- }
    t = t c
  }
  if (index(substr(d, i), ")") == 0) return ""
  return t
}
{
  if (infence) {
    fence_info($0)
    if (F_CH == fchar && F_LEN >= flen && F_REST ~ /^[ \t]*$/) infence = 0
    next
  }
  fence_info($0)
  if (F_CH != "") { infence = 1; fchar = F_CH; flen = F_LEN; next }
  rest = strip_code($0)
  while ((p = index(rest, "](")) > 0) {
    esc = (p > 1 && substr(rest, p - 1, 1) == "\\")
    rest = substr(rest, p + 2)
    if (esc) continue
    t = parse_dest(rest)
    if (t != "") print NR "\t" t
  }
}
'

fail() { printf '%s\n' "$1"; FAILS=$((FAILS + 1)); }

# check_repo ROOT ALLOWFILE ALLOWNAME: ALLOWNAME is how the allow file is named in messages.
check_repo() {
  root=$1 allow=$2 allowname=$3
  FAILS=0
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/doclinks.XXXXXX") || return 2
  : > "$tmp/allowkeys"; : > "$tmp/allowlist"; : > "$tmp/used"

  # 1. Read the allow list.
  if [ -f "$allow" ]; then
    n=0
    while IFS= read -r line || [ -n "$line" ]; do
      n=$((n + 1))
      t=${line#"${line%%[![:space:]]*}"}
      case $t in ''|'#'*) continue ;; esac
      afile=${line%% -> *}
      if [ "$afile" = "$line" ]; then fail "$allowname:$n: [bad-allow] expected 'file -> target # reason'"; continue; fi
      rest=${line#* -> }
      atarget=${rest%% # *}
      if [ "$atarget" = "$rest" ]; then fail "$allowname:$n: [bad-allow] no reason: expected 'file -> target # reason'"; continue; fi
      reason=${rest#* # }
      afile=${afile#"${afile%%[![:space:]]*}"}; afile=${afile%"${afile##*[![:space:]]}"}
      atarget=${atarget#"${atarget%%[![:space:]]*}"}; atarget=${atarget%"${atarget##*[![:space:]]}"}
      reason=${reason#"${reason%%[![:space:]]*}"}; reason=${reason%"${reason##*[![:space:]]}"}
      if [ -z "$afile" ] || [ -z "$atarget" ]; then fail "$allowname:$n: [bad-allow] empty file or target"; continue; fi
      if [ -z "$reason" ]; then fail "$allowname:$n: [bad-allow] the reason is empty"; continue; fi
      printf '%s\t%s\n' "$afile" "$atarget" >> "$tmp/allowkeys"
      printf '%s\t%s\t%s\n' "$afile" "$atarget" "$n" >> "$tmp/allowlist"
    done < "$allow"
  fi

  # 2. Check every link.
  for f in "$root"/docs/*.md "$root"/CLAUDE.md "$root"/README.md; do
    [ -f "$f" ] || continue
    rel=${f#"$root"/}
    dir=$(dirname "$f")
    awk "$AWK_LINKS" < "$f" > "$tmp/links"
    while IFS="$TAB" read -r ln target; do
      case $target in '#'*) continue ;; esac
      if printf '%s\n' "$target" | grep -Eq '^([A-Za-z][A-Za-z0-9+.-]*:|//)'; then continue; fi
      p=${target%%#*}
      p=${p%%\?*}
      p=$(printf '%s\n' "$p" | sed 's/%20/ /g')
      [ -n "$p" ] || continue
      while [ "$p" != "/" ] && [ "${p%/}" != "$p" ]; do p=${p%/}; done
      case $p in
        /*) full="$root$p" ;;
        *) full="$dir/$p" ;;
      esac
      [ -e "$full" ] && continue
      key="$rel$TAB$target"
      if grep -Fxq -- "$key" "$tmp/allowkeys"; then
        printf '%s\n' "$key" >> "$tmp/used"
      else
        fail "$rel:$ln: [broken-link] $target does not exist"
      fi
    done < "$tmp/links"
  done

  # 3. An allow entry nobody used is stale.
  while IFS="$TAB" read -r afile atarget n; do
    key="$afile$TAB$atarget"
    grep -Fxq -- "$key" "$tmp/used" || fail "$allowname:$n: [stale-allow] $afile -> $atarget is not a broken link any more: remove the entry"
  done < "$tmp/allowlist"

  rm -rf "$tmp"
  [ "$FAILS" -eq 0 ]
}

self_test() {
  cases="$SCRIPT_DIR/fixtures/doc-links"
  bad=0
  for c in good bad-broken-link bad-stale-allow bad-bad-allow; do
    dir="$cases/$c"
    if [ ! -d "$dir" ]; then printf 'self-test: missing case %s\n' "$c"; bad=$((bad + 1)); continue; fi
    out=$(sh "$SELF" "$dir" "$dir/allow.txt" 2>&1)
    code=$?
    if [ "$c" = good ]; then
      if [ "$code" -eq 0 ] && [ -z "$out" ]; then printf 'self-test: %s ok\n' "$c"
      else printf 'self-test: %s should pass quietly (exit %s)\n%s\n' "$c" "$code" "$out"; bad=$((bad + 1)); fi
    else
      rule=${c#bad-}
      if [ "$code" -ne 0 ] && printf '%s\n' "$out" | grep -Fq "[$rule]"; then printf 'self-test: %s ok\n' "$c"
      else printf 'self-test: %s should fail with [%s] (exit %s)\n%s\n' "$c" "$rule" "$code" "$out"; bad=$((bad + 1)); fi
    fi
  done
  [ "$bad" -eq 0 ]
}

case ${1-} in
  --self-test) self_test; exit $? ;;
  '')
    root=$(cd "$SCRIPT_DIR/.." && pwd) || exit 2
    check_repo "$root" "$SCRIPT_DIR/doc-links-allow.txt" "scripts/doc-links-allow.txt"
    exit $?
    ;;
  *)
    if [ $# -ne 2 ] || [ ! -d "$1" ]; then printf 'usage: check-doc-links.sh [--self-test | ROOT ALLOWFILE]\n' >&2; exit 2; fi
    root=$(cd "$1" && pwd) || exit 2
    check_repo "$root" "$2" "$2"
    exit $?
    ;;
esac
