package beelzebub

import org.scalatest.funsuite.AnyFunSuite

class ExercisesSpec extends AnyFunSuite {
  test("validateTxn accepts clean transaction and normalizes currency") {
    val raw = RawTxn(" acct-101 ", " myr ", 4500L, 1700000010L)
    assert(
      Exercises.validateTxn(raw) == Right(ValidTxn("acct-101", "MYR", 4500L, 1700000010L))
    )
  }

  test("validateTxn returns typed ValidationError variants with short-circuit order") {
    assert(Exercises.validateTxn(RawTxn("  ", "BAD", -10L, 0L)) == Left(EmptyAccountId))
    assert(Exercises.validateTxn(RawTxn("a1", "BAD", 0L, 0L)) == Left(NonPositiveAmount(0L)))
    assert(
      Exercises.validateTxn(RawTxn("a1", "EUR", 200L, 0L)) == Left(UnsupportedCurrency("EUR"))
    )

    assert(Exercises.formatError(EmptyAccountId).contains("empty"))
    assert(Exercises.formatError(NonPositiveAmount(-5L)).contains("-5"))
    assert(Exercises.formatError(UnsupportedCurrency("JPY")).contains("JPY"))
  }

  test("reduceByKeyWindowed aggregates amounts into tumbling windows per account") {
    val txns = Seq(
      ValidTxn("acct-1", "MYR", 1200L, 65L),
      ValidTxn("acct-1", "MYR", 800L, 119L),
      ValidTxn("acct-1", "MYR", 500L, 120L),
      ValidTxn("acct-2", "USD", 3000L, 90L)
    )

    val totals = Exercises.reduceByKeyWindowed(txns, windowSeconds = 60L)

    assert(totals(WindowKey("acct-1", 60L)) == 2000L)
    assert(totals(WindowKey("acct-1", 120L)) == 500L)
    assert(totals(WindowKey("acct-2", 60L)) == 3000L)
    assert(totals.size == 3)
  }

  test("saltedWindowReduce matches unsalted reduction under skewed hot keys") {
    val hotKeyTxns = (0 until 100).map { i =>
      ValidTxn("hot-merchant", "MYR", 150L, 60L + (i % 30))
    } ++ Seq(
      ValidTxn("cold-merchant", "SGD", 900L, 65L),
      ValidTxn("hot-merchant", "MYR", 500L, 125L)
    )

    val direct = Exercises.reduceByKeyWindowed(hotKeyTxns, windowSeconds = 60L)
    val salted = Exercises.saltedWindowReduce(hotKeyTxns, windowSeconds = 60L, saltBuckets = 8)

    assert(salted == direct)
    assert(salted(WindowKey("hot-merchant", 60L)) == 15000L)
    assert(salted(WindowKey("hot-merchant", 120L)) == 500L)
    assert(salted(WindowKey("cold-merchant", 60L)) == 900L)

    assertThrows[IllegalArgumentException] {
      Exercises.saltedWindowReduce(hotKeyTxns, windowSeconds = 0L, saltBuckets = 4)
    }
    assertThrows[IllegalArgumentException] {
      Exercises.saltedWindowReduce(hotKeyTxns, windowSeconds = 60L, saltBuckets = 0)
    }
  }
}
