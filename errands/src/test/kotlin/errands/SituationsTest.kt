package errands

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private class Notebook : Memory {
    private var ends: Map<String, End> = emptyMap()
    private var current: Order? = null
    override fun ends() = ends
    override fun current() = current
    override fun save(ends: Map<String, End>, current: Order?) {
        this.ends = LinkedHashMap(ends)
        this.current = current
    }
}

private fun line(step: Step) = when (step) {
    is Step.Go -> "go ${step.place}"
    is Step.Say -> "say ${step.text}"
    is Step.Note -> "note ${step.text}"
    is Step.Report -> "report ${step.id} ${step.end}"
}

/** Plays one story from situations/ and returns it with the answers this code gives. */
private fun play(story: String): String {
    val names = HashMap<String, String>()
    var places = emptyList<String>()
    val memory = Notebook()
    var runner = Runner(names, memory)
    val out = mutableListOf<String>()
    for (row in story.lines().filter { it.isNotEmpty() && !it.startsWith(">") }) {
        out += row
        val rest = row.substringAfter(' ', "")
        val steps: List<Step> = when (row.substringBefore(' ')) {
            "names" -> { names[rest.substringBefore(" = ")] = rest.substringAfter(" = "); emptyList() }
            "places" -> { places = rest.split(", "); emptyList() }
            "offline" -> runner.unreachable()
            "restart" -> { runner = Runner(names, memory); runner.wake(places) }
            "robot" -> runner.robot(rest.substringBeforeLast(' '), rest.substringAfterLast(' '))
            "fetch" -> runner.fetched(rest.split("; ").filter { it.isNotEmpty() }.map {
                val w = it.split(" ")
                Order(w[0], w[1], w.subList(2, w.size - 1).joinToString(" "), w.last())
            }, places)
            else -> emptyList()
        }
        steps.forEach { out += "> ${line(it)}" }
    }
    return out.joinToString("\n")
}

class SituationsTest {
    private fun stories(name: String) = File(System.getProperty("situations"), name).readText().trim().split("\n\n")

    @Test fun `written stories end as written`() = stories("written.txt").forEach { assertEquals(it, play(it)) }

    @Test fun `random stories end as in the browser`() {
        val all = stories("random.txt")
        assertEquals(300, all.size)
        all.forEach { assertEquals(it, play(it)) }
    }

    @Test fun `the errand is written down before the robot moves`() {
        var moving = false
        val memory = object : Memory {
            override fun ends() = emptyMap<String, End>()
            override fun current(): Order? = null
            override fun save(ends: Map<String, End>, current: Order?) { assertTrue(!moving); moving = current != null }
        }
        val steps = Runner(emptyMap(), memory).fetched(listOf(Order("1", "MOVE", "Lobby", "PENDING")), listOf("Lobby"))
        assertTrue(moving && steps.last() == Step.Go("Lobby"))
    }
}
