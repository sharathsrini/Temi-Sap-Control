package com.example.temisap

import android.content.SharedPreferences
import errands.End
import errands.Memory
import errands.Order
import org.json.JSONObject

/** Keeps the errand under way and how each order ended, so that a restart loses nothing. */
class StoredMemory(private val store: SharedPreferences) : Memory {
    override fun ends(): Map<String, End> {
        val saved = JSONObject(store.getString("ends", "{}")!!)
        return saved.keys().asSequence().associateWith { End.valueOf(saved.getString(it)) }
    }

    override fun current(): Order? {
        val o = JSONObject(store.getString("current", null) ?: return null)
        return Order(o.getString("id"), o.getString("action"), o.getString("target"), o.getString("status"))
    }

    override fun save(ends: Map<String, End>, current: Order?) {
        val order = current?.let {
            JSONObject().put("id", it.id).put("action", it.action).put("target", it.target).put("status", it.status).toString()
        }
        // commit, not apply: it has to be on disk before the robot moves.
        store.edit().putString("ends", JSONObject(ends.mapValues { it.value.name }).toString()).putString("current", order).commit()
    }
}
