import java.util.Properties

plugins {
    id("ivy.feature")
    id("ivy.room")
    id("ivy.integration.testing")
}

val localProps = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) {
        file.inputStream().use { load(it) }
    }
}

fun readSupabaseProp(name: String): String {
    val value = localProps.getProperty(name)
        ?: System.getenv(name)
        ?: ""
    return value.trim().replace("\\", "\\\\").replace("\"", "\\\"")
}

android {
    namespace = "com.ivy.data"

    buildFeatures {
        buildConfig = true
    }

    defaultConfig {
        buildConfigField("String", "SUPABASE_URL", "\"${readSupabaseProp("SUPABASE_URL")}\"")
        buildConfigField(
            "String",
            "SUPABASE_PUBLISHABLE_KEY",
            "\"${readSupabaseProp("SUPABASE_PUBLISHABLE_KEY")}\""
        )
    }
}

dependencies {
    implementation(projects.shared.base)
    api(projects.shared.data.model)

    api(libs.datastore)
    implementation(libs.bundles.ktor)
    implementation(libs.androidx.work)

    testImplementation(projects.shared.data.modelTesting)
    androidTestImplementation(libs.bundles.integration.testing)
}
