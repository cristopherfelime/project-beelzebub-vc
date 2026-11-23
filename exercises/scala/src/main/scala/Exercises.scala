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

  /**
   * Validates raw incoming transactions using right-biased Either[ValidationError, ValidTxn].
   */
  def validateTxn(raw: RawTxn): Either[ValidationError, ValidTxn] = {
    // STUDY CHALLENGE: clear this body and implement chained Either validation.
    val cleanAccount = raw.accountId.trim
    val cleanCurrency = raw.currency.trim.toUpperCase

    if (cleanAccount.isEmpty) {
      Left(EmptyAccountId)
    } else if (raw.amountCents <= 0L) {
      Left(NonPositiveAmount(raw.amountCents))
    } else if (!SupportedCurrencies.contains(cleanCurrency)) {
      Left(UnsupportedCurrency(cleanCurrency))
    } else {
      Right(ValidTxn(cleanAccount, cleanCurrency, raw.amountCents, raw.epochSeconds))
    }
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
}
