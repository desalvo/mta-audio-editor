plugins {
    id("com.android.application")
}

android {
    namespace = "com.desalvo.mtaaudioeditor.mobile"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.desalvo.mtaaudioeditor.mobile"
        minSdk = 26
        targetSdk = 36
        versionCode = 30210
        versionName = "0.3.0"
        buildConfigField("String", "MTA_REVISION", "\"210\"")
    }

    signingConfigs {
        val path = System.getenv("MTA_ANDROID_KEYSTORE_PATH")
        if (!path.isNullOrBlank()) {
            create("releaseFromEnv") {
                storeFile = file(path)
                storePassword = System.getenv("MTA_ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("MTA_ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("MTA_ANDROID_KEY_PASSWORD")
            }
        }
    }

    // Only the two direct distribution types compile the external installer.
    sourceSets {
        getByName("debug").java.srcDir("src/direct/java")
        getByName("release").java.srcDir("src/direct/java")
    }

    buildTypes {
        create("play") {
            isDebuggable = false
            isMinifyEnabled = false
            signingConfig = null
            matchingFallbacks += listOf("release")
        }
        release {
            isMinifyEnabled = false
            signingConfigs.findByName("releaseFromEnv")?.let { signingConfig = it }
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

}


androidComponents {
    onVariants(selector().withBuildType("play")) { variant ->
        val code = providers.gradleProperty("playVersionCode").map { it.toInt() }
        if (code.isPresent) variant.outputs.forEach { it.versionCode.set(code) }
    }
}

dependencies {
    implementation("androidx.core:core:1.19.1")
    val runtime = "com.microsoft.onnxruntime:onnxruntime-android:1.31.1"
    add("debugImplementation", runtime)
    add("releaseImplementation", runtime)
}
