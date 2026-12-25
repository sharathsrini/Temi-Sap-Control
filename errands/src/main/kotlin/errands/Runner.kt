package errands

/** One row from SAP. */
data class Order(val id: String, val action: String, val target: String, val status: String)

/** What became of an order. */
enum class End { DONE, FAILED, REFUSED }

/** What the app should do next. The app only carries these out; it decides nothing itself. */
sealed class Step {
    data class Go(val place: String) : Step()
    data class Say(val text: String) : Step()
    /** SAP should hear about this. See the README: the call that would tell it does not exist yet. */
    data class Report(val id: String, val end: End) : Step()
    data class Note(val text: String) : Step()
}

/**
 * What the robot has to remember when the app is closed: how each order ended, and the one it
 * was working on. `save` is called before the robot moves, never after.
 */
interface Memory {
    fun ends(): Map<String, End>
    fun current(): Order?
    fun save(ends: Map<String, End>, current: Order?)
}

/**
 * Takes orders one at a time and sees each one through.
 *
 * - An order that has ended is never started again, however often SAP sends it.
 * - An order for an unknown place is refused, and the next one gets its turn.
 * - A blocked robot tries again, up to [tries] times, and then gives up and says so.
 * - Losing the network changes nothing about the errand under way.
 */
class Runner(private val names: Map<String, String>, private val memory: Memory, private val tries: Int = 3) {
    private val ends = LinkedHashMap(memory.ends())
    private var current: Order? = memory.current()
    private var tried = 0

    /** Call once when the app starts. Goes on with the errand that a crash or a restart cut off. */
    fun wake(places: Collection<String>): List<Step> {
        val order = current ?: return listOf(Step.Note("Ready."))
        return listOf(Step.Note("Going on with ${order.id} after a restart.")) + go(order, places)
    }

    /** SAP answered with these orders, oldest first. */
    fun fetched(orders: List<Order>, places: Collection<String>): List<Step> {
        current?.let { return listOf(Step.Note("Busy with ${it.id}.")) }
        val steps = mutableListOf<Step>()
        for (order in orders) {
            if (order.action != "MOVE" || order.status != "PENDING" || order.id in ends) continue
            val started = go(order, places)
            steps += started
            if (current != null) return steps
        }
        if (steps.isEmpty()) steps += Step.Note("Nothing new.")
        return steps
    }

    /** SAP could not be reached. */
    fun unreachable(): List<Step> =
        listOf(Step.Note(current?.let { "SAP is out of reach. Going on with ${it.id}." } ?: "SAP is out of reach."))

    /** The robot reports on a drive. It also reports drives that somebody else started. */
    fun robot(place: String, status: String): List<Step> {
        val order = current ?: return emptyList()
        if (placeFor(order) != place) return emptyList()
        return when (status) {
            "complete" -> end(order, End.DONE) + Step.Say("I have arrived at $place.")
            "abort" -> {
                if (tried < tries) {
                    tried++
                    listOf(Step.Note("Blocked. Try $tried of $tries."), Step.Go(place))
                } else {
                    end(order, End.FAILED) + Step.Say("I could not get to $place.")
                }
            }
            else -> emptyList()
        }
    }

    private fun placeFor(order: Order) = names[order.target.trim().lowercase()] ?: order.target.trim()

    private fun go(order: Order, places: Collection<String>): List<Step> {
        val place = placeFor(order)
        if (place !in places) return end(order, End.REFUSED) + Step.Say("I do not know where $place is.")
        current = order
        tried = 1
        memory.save(ends, current)
        return listOf(Step.Say("New order. Going to $place."), Step.Go(place))
    }

    private fun end(order: Order, how: End): List<Step> {
        ends[order.id] = how
        current = null
        memory.save(ends, null)
        return listOf(Step.Report(order.id, how))
    }
}
