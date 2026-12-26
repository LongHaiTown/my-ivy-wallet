plugins {
    id("ivy.feature")
}

android {
    namespace = "com.ivy.ui"
}

dependencies {
    api(projects.shared.base)
    implementation(projects.shared.domain)
}