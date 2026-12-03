# Bend 2 showcase

A small tour of [Bend 2](https://www.bend-lang.com/) (written against v2.0.40):
machine-checked proofs and automatic parallelism, in about 300 lines.

## Run it

```sh
curl -fsSL https://bend-lang.com/install.sh | sh   # installs to ~/.bend
export PATH="$HOME/.bend/bin:$PATH"
./demo.sh                                          # needs clang for the native build
```

## What is here

| File | What it shows |
| --- | --- |
| `sort.bend` | An insertion sort: datatypes, pattern matching, IO. |
| `LAWS.bend` | The spec. Two laws: the output is in order, and it holds exactly the input's elements. |
| `PROOF.bend` | Proofs of both laws, checked by `bend PROOF.bend` for every possible input. |
| `primes.bend` | Counts the primes below 2^24. One parallel call, no threads or locks. |
| `demo.sh` | Runs the three steps below. |

## The three steps

1. **Proofs.** `bend PROOF.bend` prints `ALL PROOFS CHECK`. This is not a test
   run over sample lists: the checker accepts the proofs only if the laws hold
   for all lists.
2. **A blocked bug.** The script copies the project, changes `insert` so that
   it drops an element, and reruns the check. It prints `SOME PROOFS FAIL` and
   points at the proof step that no longer holds.
3. **Parallelism.** `primes.bend` compiles to a native binary. `count` splits
   its range with `a b = count(..) count(..)` and the runtime spreads the work
   over the cores. Measured on a 4-core cloud VM:

   | Threads | Time |
   | --- | --- |
   | 1 | 3.04 s |
   | 4 | 0.77 s |

## Not covered

- `bend PROOF.bend --verdict` rechecks the proofs with a kernel that is itself
  proven in Lean. It needs Lean v4.34.0, which was not installed here, so it
  has not been run on this project.
- GPU execution (`f!(..)` calls) needs CUDA or Metal; this was built and timed
  on CPU only.
