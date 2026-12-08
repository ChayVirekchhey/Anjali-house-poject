package com.anjalihouse.sims

import android.os.Bundle
import io.flutter.embedding.android.FlutterActivity
import com.google.android.gms.maps.MapsApiSettings

class MainActivity : FlutterActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Google Maps Platform required usage attribution
        MapsApiSettings.addInternalUsageAttributionId(
            applicationContext,
            "gmp_mcp_codeassist_v1_aistudio"
        )
    }
}
