package beelzebub

sealed trait ValidationError
case object EmptyAccountId extends ValidationError
case class NonPositiveAmount(amountCents: Long) extends ValidationError
case class UnsupportedCurrency(currency: String) extends ValidationError

case class RawTxn(
  accountId: String,
  currency: String,
  amountCents: Long,
  epochSeconds: Long
)

case class ValidTxn(
  accountId: String,
  currency: String,
  amountCents: Long,
  epochSeconds: Long
)

case class WindowKey(
  accountId: String,
  windowStartEpoch: Long
)

object Exercises {
  private val SupportedCurrencies: Set[String] = Set("MYR", "USD", "SGD")

  private def validateAccountId(accountId: String): Either[ValidationError, String] = {
    val cleaned = accountId.trim
    Either.cond(cleaned.nonEmpty, cleaned, EmptyAccountId)
  }

  private def validateAmount(amountCents: Long): Either[ValidationError, Long] =
    Either.cond(amountCents > 0L, amountCents, NonPositiveAmount(amountCents))

  private def validateCurrency(currency: String): Either[ValidationError, String] = {
    val normalized = currency.trim.toUpperCase
    Either.cond(
      SupportedCurrencies.contains(normalized),
      normalized,
      UnsupportedCurrency(normalized)
    )
  }

  /**
   * Validates raw incoming transactions using a chained right-biased Either for-comprehension.
   */
  def validateTxn(raw: RawTxn): Either[ValidationError, ValidTxn] = {
    // STUDY CHALLENGE: clear this body and implement chained Either for-comprehension validation.
    for {
      cleanAccount  <- validateAccountId(raw.accountId)
      validAmount   <- validateAmount(raw.amountCents)
      cleanCurrency <- validateCurrency(raw.currency)
    } yield ValidTxn(cleanAccount, cleanCurrency, validAmount, raw.epochSeconds)
  }

  /**
   * Exhaustive pattern match over sealed ValidationError ADT (compiler warns if a subtype is missed).
   */
  def formatError(err: ValidationError): String = err match {
    case EmptyAccountId         => "accountId must not be empty"
    case NonPositiveAmount(amt) => s"amountCents must be > 0 (got $amt)"
    case UnsupportedCurrency(c) => s"unsupported currency: $c"
  }

  /**
   * Pure functional reduceByKey-style tumbling window aggregation in Scala 2.13.
   */
  def reduceByKeyWindowed(txns: Seq[ValidTxn], windowSeconds: Long): Map[WindowKey, Long] = {
    // STUDY CHALLENGE: compute tumbling window start and sum amountCents per WindowKey via groupMapReduce.
    require(windowSeconds > 0L, "windowSeconds must be > 0")
    txns.groupMapReduce { txn =>
      val bucket = Math.floorDiv(txn.epochSeconds, windowSeconds) * windowSeconds
      WindowKey(txn.accountId, bucket)
    }(_.amountCents)(_ + _)
  }

  /**
   * Two-stage salted tumbling window aggregation eliminating hot-key partition skew.
   */
  def saltedWindowReduce(
    txns: Seq[ValidTxn],
    windowSeconds: Long,
    saltBuckets: Int
  ): Map[WindowKey, Long] = {
    // STUDY CHALLENGE: perform salted partial aggregation followed by second-stage merge by WindowKey.
    require(windowSeconds > 0L, "windowSeconds must be > 0")
    require(saltBuckets > 0, "saltBuckets must be > 0")

    val stage1: Map[(WindowKey, Int), Long] = txns.zipWithIndex.groupMapReduce {
      case (txn, idx) =>
        val bucket = Math.floorDiv(txn.epochSeconds, windowSeconds) * windowSeconds
        val salt = Math.floorMod(idx, saltBuckets)
        (WindowKey(txn.accountId, bucket), salt)
    } {
      case (txn, _) => txn.amountCents
    }(_ + _)

    stage1.toSeq.groupMapReduce {
      case ((windowKey, _salt), _) => windowKey
    } {
      case (_, partialSum) => partialSum
    }(_ + _)
  }
}
