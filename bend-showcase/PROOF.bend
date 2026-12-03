# Proofs of the laws in LAWS.bend. `bend PROOF.bend` prints ALL PROOFS CHECK
# only when every law holds for every input; it is the gate to run before a
# commit. Each `law` here is a helper lemma, and the def under it is its proof.

import Base
import ./sort.bend as S
import ./LAWS.bend as Laws

# ---------------------------------------------------------------------------
# sort_keeps_all
# ---------------------------------------------------------------------------

law tally_swap:
  for p: Bool
  for q: Bool
  for n: Nat
  {Laws.tally(p, Laws.tally(q, n)) == Laws.tally(q, Laws.tally(p, n)) : Nat}

def tally_swap(p, q, n):
  match p q:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      {==}

law count_pick:
  for +x: Nat
  for c: Bool
  for -a: List<&2, Nat>
  for -b: List<&2, Nat>
  for -n: Nat
  for ea: {Laws.count(x, a) == n : Nat}
  for eb: {Laws.count(x, b) == n : Nat}
  {Laws.count(x, S.pick(c, a, b)) == n : Nat}

def count_pick(x, c, a, b, n, ea, eb):
  match c:
    case True{}:
      ea
    case False{}:
      eb

law tally_push:
  for sh: Bool
  for sy: Bool
  for c: Nat
  for -m: Nat
  for ih: {m == Laws.tally(sy, c) : Nat}
  {Laws.tally(sh, m) == Laws.tally(sy, Laws.tally(sh, c)) : Nat}

law count_insert:
  for +x: Nat
  for +y: Nat
  for xs: List<&2, Nat>
  {Laws.count(x, S.insert(y, xs)) == Laws.tally(Laws.same(x, y), Laws.count(x, xs)) : Nat}

def tally_push(sh, sy, c, m, ih):
  %Equal.sym(Nat, m, Laws.tally(sy, c), ih) : {Laws.tally(sh, _) == Laws.tally(sy, Laws.tally(sh, c)) : Nat}
  tally_swap(sh, sy, c)

def count_insert(x, y, xs):
  match xs:
    case Nil{}:
      {==}
    case Con{+h, +t}:
      count_pick(x, S.le(y, h), y <> h <> t, h <> S.insert(y, t),
        Laws.tally(Laws.same(x, y), Laws.tally(Laws.same(x, h), Laws.count(x, t))),
        {==},
        tally_push(Laws.same(x, h), Laws.same(x, y), Laws.count(x, t),
          Laws.count(x, S.insert(y, t)), count_insert(x, y, t)))

def Laws.sort_keeps_all(x, xs):
  match xs:
    case Nil{}:
      {==}
    case Con{+h, +t}:
      %Laws.sort_keeps_all(x, t) : {Laws.count(x, S.insert(h, S.sort(t))) == Laws.tally(Laws.same(x, h), _) : Nat}
      count_insert(x, h, S.sort(t))

# ---------------------------------------------------------------------------
# sort_is_sorted
# ---------------------------------------------------------------------------

def IsTrue(b: Bool) -> Type:
  match b:
    case True{}:
      Unit
    case False{}:
      Empty

law true_is_not_false:
  for e: {True{} == False{} : Bool}
  Empty

def true_is_not_false(e):
  %e : IsTrue(_)
  Unit{}

def absurd(-A: Type, e: Empty) -> A:
  match e:

law le_total:
  for a: Nat
  for b: Nat
  for e: {S.le(a, b) == False{} : Bool}
  {S.le(b, a) == True{} : Bool}

def le_total(a, b, e):
  match a b:
    case 0n _:
      absurd({S.le(b, 0n) == True{} : Bool}, true_is_not_false(e))
    case 1n+ap 0n:
      {==}
    case 1n+ap 1n+bp:
      le_total(ap, bp, e)

law and_left:
  for a: Bool
  for -b: Bool
  for e: {Bool.and(a, b) == True{} : Bool}
  {a == True{} : Bool}

def and_left(a, b, e):
  match a:
    case False{}:
      e
    case True{}:
      {==}

law and_right:
  for a: Bool
  for -b: Bool
  for e: {Bool.and(a, b) == True{} : Bool}
  {b == True{} : Bool}

def and_right(a, b, e):
  match a:
    case False{}:
      absurd({b == True{} : Bool}, true_is_not_false(Equal.sym(Bool, False{}, True{}, e)))
    case True{}:
      e

law and_both:
  for a: Bool
  for b: Bool
  for ea: {a == True{} : Bool}
  for eb: {b == True{} : Bool}
  {Bool.and(a, b) == True{} : Bool}

def and_both(a, b, ea, eb):
  match a:
    case False{}:
      ea
    case True{}:
      eb

law first_le_pick:
  for -h: Nat
  for c: Bool
  for -a: List<&2, Nat>
  for -b: List<&2, Nat>
  for ea: {Laws.first_le(h, a) == True{} : Bool}
  for eb: {Laws.first_le(h, b) == True{} : Bool}
  {Laws.first_le(h, S.pick(c, a, b)) == True{} : Bool}

def first_le_pick(h, c, a, b, ea, eb):
  match c:
    case True{}:
      ea
    case False{}:
      eb

# If h <= x and h <= the head of t, then h <= the head of insert(x, t).
law first_le_insert:
  for +h: Nat
  for +x: Nat
  for t: List<&2, Nat>
  for e1: {S.le(h, x) == True{} : Bool}
  for e2: {Laws.first_le(h, t) == True{} : Bool}
  {Laws.first_le(h, S.insert(x, t)) == True{} : Bool}

def first_le_insert(h, x, t, e1, e2):
  match t:
    case Nil{}:
      e1
    case Con{+k, +u}:
      first_le_pick(h, S.le(x, k), x <> k <> u, k <> S.insert(x, u), e1, e2)

# One step of sorted_insert, with the comparison's outcome named c.
law sorted_insert.step:
  for +x: Nat
  for +h: Nat
  for +t: List<&2, Nat>
  for c: Bool
  for ec: {S.le(x, h) == c : Bool}
  for e: {Laws.is_sorted(h <> t) == True{} : Bool}
  for ih: {Laws.is_sorted(S.insert(x, t)) == True{} : Bool}
  {Laws.is_sorted(S.pick(c, x <> h <> t, h <> S.insert(x, t))) == True{} : Bool}

def sorted_insert.step(x, h, t, c, ec, e, ih):
  match c:
    case True{}:
      and_both(S.le(x, h), Laws.is_sorted(h <> t), ec, e)
    case False{}:
      and_both(Laws.first_le(h, S.insert(x, t)), Laws.is_sorted(S.insert(x, t)),
        first_le_insert(h, x, t, le_total(x, h, ec),
          and_left(Laws.first_le(h, t), Laws.is_sorted(t), e)),
        ih)

# Inserting into a sorted list gives a sorted list.
law sorted_insert:
  for +x: Nat
  for xs: List<&2, Nat>
  for +e: {Laws.is_sorted(xs) == True{} : Bool}
  {Laws.is_sorted(S.insert(x, xs)) == True{} : Bool}

def sorted_insert(x, xs, e):
  match xs:
    case Nil{}:
      {==}
    case Con{+h, +t}:
      sorted_insert.step(x, h, t, S.le(x, h), {==}, e,
        sorted_insert(x, t, and_right(Laws.first_le(h, t), Laws.is_sorted(t), e)))

def Laws.sort_is_sorted(xs):
  match xs:
    case Nil{}:
      {==}
    case Con{h, +t}:
      sorted_insert(h, S.sort(t), Laws.sort_is_sorted(t))
