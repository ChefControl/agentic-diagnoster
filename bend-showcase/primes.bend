# Count the primes below 2^24, in parallel.
#
# There are no threads, locks or pools here. `count` splits its range in two
# with a parallel call, and the runtime spreads the halves over every core.

import Base

# Trial division of n by the odd numbers d, d+2, ... `past` says d*d > n (no
# divisor was found) and `hit` says d divides n. Bend demands that every
# function terminates, so the loop counts down a `Nat` of fuel: 2048 odd
# divisors are enough for any n below 2^24.
def trial(fuel: Nat, +n: U32, +d: U32, past: Bool, hit: Bool) -> Bool:
  match fuel past hit:
    case 0n _ _:
      True{}
    case 1n+f True{} _:
      True{}
    case 1n+f False{} True{}:
      False{}
    case 1n+f False{} False{}:
      +e = (d + 2 : U32)
      trial(f, n, e, (e * e > n : U32), U32.is_zero((n % e : U32)))

def is_prime.odd(+n: U32, even: Bool) -> U32:
  match even:
    case True{}:
      Bool.to_u32(U32.is_eq(n, 2))
    case False{}:
      Bool.to_u32(Bool.and((n > 1 : U32), trial(2048n, n, 3, (9 > n : U32), U32.is_zero((n % 3 : U32)))))

def is_prime(+n: U32) -> U32:
  is_prime.odd(n, U32.is_even(n))

# Primes in [lo, lo + 2^depth).
def count(+depth: Nat, +lo: U32) -> U32:
  match depth:
    case 0n:
      is_prime(lo)
    case 1n+d:
      a b = count(d, lo) count(d, (lo + (1 << d) : U32))  # parallel call
      (a + b : U32)

def main() -> IO(Unit):
  do IO<Unit>:
    IO.print("primes below 2^24: " ++ U32.show(count(24n, 0)))
