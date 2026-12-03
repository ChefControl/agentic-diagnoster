# The spec for sort.bend, written by a human. Together the two laws pin down
# sorting completely: the output is in order, and it holds exactly the same
# elements as the input. `bend PROOF.bend` checks them for every input.

import Base
import ./sort.bend as S

# True when every element is <= the one after it.
def first_le(h: Nat, t: List<&2, Nat>) -> Bool:
  match t:
    case Nil{}:
      True{}
    case Con{k, u}:
      S.le(h, k)

def is_sorted(xs: List<&2, Nat>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case Con{+h, +t}:
      Bool.and(first_le(h, t), is_sorted(t))

def same(a: Nat, b: Nat) -> Bool:
  match a b:
    case 0n 0n:
      True{}
    case 0n 1n+bp:
      False{}
    case 1n+ap 0n:
      False{}
    case 1n+ap 1n+bp:
      same(ap, bp)

def tally(hit: Bool, n: Nat) -> Nat:
  match hit:
    case True{}:
      1n+n
    case False{}:
      n

# How many times x appears in xs.
def count(+x: Nat, xs: List<&2, Nat>) -> Nat:
  match xs:
    case Nil{}:
      0n
    case Con{h, t}:
      tally(same(x, h), count(x, t))

# LAW: the output of sort is in ascending order.
law sort_is_sorted:
  for xs: List<&2, Nat>
  {is_sorted(S.sort(xs)) == True{} : Bool}

# LAW: sort neither drops, adds nor changes an element.
law sort_keeps_all:
  for +x: Nat
  for xs: List<&2, Nat>
  {count(x, S.sort(xs)) == count(x, xs) : Nat}
