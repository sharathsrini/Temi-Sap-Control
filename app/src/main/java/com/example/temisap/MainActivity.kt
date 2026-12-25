package com.example.temisap

import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.util.Log
import android.widget.Button
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.example.temisap.network.ODataResponse
import com.example.temisap.network.SapHanaApiClient
import com.robotemi.sdk.Robot
import com.robotemi.sdk.TtsRequest
import com.robotemi.sdk.listeners.OnGoToLocationStatusChangedListener
import com.robotemi.sdk.listeners.OnRobotReadyListener
import errands.End
import errands.Order
import errands.Runner
import errands.Step
import retrofit2.Call
import retrofit2.Callback
import retrofit2.Response

/** Buttons, speech and wheels. Every decision is made in the errands module. */
class MainActivity : AppCompatActivity(), OnGoToLocationStatusChangedListener, OnRobotReadyListener {
    private lateinit var robot: Robot
    private lateinit var runner: Runner
    private lateinit var tvSapStatus: TextView
    private lateinit var tvRobotStatus: TextView
    private var awake = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        tvSapStatus = findViewById(R.id.tvSapStatus)
        tvRobotStatus = findViewById(R.id.tvRobotStatus)
        robot = Robot.getInstance()
        runner = Runner(PLACES, StoredMemory(getSharedPreferences("errands", Context.MODE_PRIVATE)))
        findViewById<Button>(R.id.btnFetchData).setOnClickListener { fetch() }
        findViewById<Button>(R.id.btnDemoMode).setOnClickListener {
            // A new number each time, so that the demo can be shown twice.
            val order = Order("demo-${System.currentTimeMillis()}", "MOVE", PLACES.keys.first(), "PENDING")
            carryOut(runner.fetched(listOf(order), robot.locations))
        }
    }

    override fun onStart() {
        super.onStart()
        robot.addOnRobotReadyListener(this)
        robot.addOnGoToLocationStatusChangedListener(this)
    }

    override fun onStop() {
        super.onStop()
        robot.removeOnGoToLocationStatusChangedListener(this)
        robot.removeOnRobotReadyListener(this)
    }

    override fun onRobotReady(isReady: Boolean) {
        if (!isReady || awake) return
        awake = true
        runOnUiThread { carryOut(runner.wake(robot.locations)) }
    }

    private fun fetch() {
        show("Connecting to SAP...", WAITING)
        SapHanaApiClient.instance.getPendingCommands().enqueue(object : Callback<ODataResponse> {
            override fun onResponse(call: Call<ODataResponse>, response: Response<ODataResponse>) {
                if (!response.isSuccessful) {
                    Log.e(TAG, "SAP answered ${response.code()}")
                    carryOut(runner.unreachable())
                    return
                }
                val orders = response.body()?.value.orEmpty().map { Order(it.id, it.action, it.target, it.status) }
                carryOut(runner.fetched(orders, robot.locations))
            }

            override fun onFailure(call: Call<ODataResponse>, t: Throwable) {
                Log.e(TAG, "SAP did not answer", t)
                carryOut(runner.unreachable())
            }
        })
    }

    override fun onGoToLocationStatusChanged(location: String, status: String, descriptionId: Int, description: String) {
        runOnUiThread {
            tvRobotStatus.text = getString(R.string.robot_status, status, location)
            carryOut(runner.robot(location, status))
        }
    }

    private fun carryOut(steps: List<Step>) {
        for (step in steps) {
            when (step) {
                is Step.Go -> robot.goTo(step.place)
                is Step.Say -> {
                    show(step.text, WAITING)
                    robot.speak(TtsRequest.create(step.text, false))
                }
                is Step.Note -> show(step.text, QUIET)
                is Step.Report -> {
                    // SAP is not told yet. The service would need a call for it: see the README.
                    Log.i(TAG, "Order ${step.id}: ${step.end}")
                    show("Order ${step.id}: ${step.end}", if (step.end == End.DONE) GOOD else BAD)
                }
            }
        }
    }

    private fun show(text: String, colour: String) {
        tvSapStatus.text = text
        tvSapStatus.setTextColor(Color.parseColor(colour))
    }

    private companion object {
        const val TAG = "ERRANDS"
        const val WAITING = "#FF9800"
        const val GOOD = "#4CAF50"
        const val BAD = "#F44336"
        const val QUIET = "#9E9E9E"
    }
}
