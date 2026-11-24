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
  def validateTxn(raw: RawTxn): Either[ValidationError, ValidTxn] = ???

  def formatError(err: ValidationError): String = ???

  def reduceByKeyWindowed(txns: Seq[ValidTxn], windowSeconds: Long): Map[WindowKey, Long] = ???

  def saltedWindowReduce(
    txns: Seq[ValidTxn],
    windowSeconds: Long,
    saltBuckets: Int
  ): Map[WindowKey, Long] = ???
}
