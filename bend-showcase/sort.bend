# Insertion sort over natural numbers. LAWS.bend says what "sorted" means,
# and PROOF.bend proves this code obeys it, for every possible input.

import Base

def le(a: Nat, b: Nat) -> Bool:
  match a b:
    case 0n _:
      True{}
    case 1n+ap 0n:
      False{}
    case 1n+ap 1n+bp:
      le(ap, bp)

def pick(c: Bool, a: List<&2, Nat>, b: List<&2, Nat>) -> List<&2, Nat>:
  match c:
    case True{}:
      a
    case False{}:
      b

# Puts x in front of the first element that is not smaller than it.
def insert(+x: Nat, xs: List<&2, Nat>) -> List<&2, Nat>:
  match xs:
    case Nil{}:
      [x]
    case Con{+h, +t}:
      pick(le(x, h), x <> h <> t, h <> insert(x, t))

def sort(xs: List<&2, Nat>) -> List<&2, Nat>:
  match xs:
    case Nil{}:
      Nil{}
    case Con{h, t}:
      insert(h, sort(t))

def main() -> IO(Unit):
  do IO<Unit>:
    xs : List<&2, Nat> = [31n, 4n, 15n, 9n, 26n, 5n, 3n, 58n, 9n, 7n]
    IO.print(List.show(~&2, ~Nat, ~Nat.show, sort(xs)))
