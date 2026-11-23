name := "beelzebub-scala-exercises"

version := "0.1.0"

scalaVersion := "2.13.15"

scalacOptions ++= Seq(
  "-deprecation",
  "-feature",
  "-unchecked",
  "-Xlint"
)

libraryDependencies += "org.scalatest" %% "scalatest" % "3.2.19" % Test
