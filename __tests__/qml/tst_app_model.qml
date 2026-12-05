import QtQuick
import QtTest
import "../../AppModel.mjs" as AppModel

TestCase {
  name: "AppModel"

  function test_quotesTheLuaStringInQt() {
    compare(AppModel.luaQuoted("a\\b\nc\rd\""), "\"a\\\\b\\nc\\rd\\\"\"")
  }
}
