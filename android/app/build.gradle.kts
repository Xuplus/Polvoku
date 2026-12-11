import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
}

// The app version follows package.json; versionCode grows every minute so any newer
// build installs over an older one (CI and local builds alike). Override with VERSION_CODE.
val pkg = JsonSlurper().parse(rootProject.file("../package.json")) as Map<*, *>
val autoVersionCode = (System.currentTimeMillis() / 60_000L - 29_000_000L).toInt()

android {
    namespace = "es.elnuevos.polvoku"
    compileSdk = 36

    defaultConfig {
        applicationId = "es.elnuevos.polvoku"
        minSdk = 26
        targetSdk = 35
        versionCode = System.getenv("VERSION_CODE")?.toInt() ?: autoVersionCode
        versionName = pkg["version"] as String
    }

    // TEST key, committed on purpose so every build (local or CI) can update the
    // previous install without losing progress. Not for a store release.
    signingConfigs {
        create("test") {
            storeFile = rootProject.file("polvoku-test.keystore")
            storePassword = "polvoku-test"
            keyAlias = "polvoku"
            keyPassword = "polvoku-test"
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("test")
            applicationIdSuffix = ".debug"
        }
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("test")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        checkReleaseBuilds = false
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
}
