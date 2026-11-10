plugins {
    kotlin("jvm") version "2.4.20"
    kotlin("plugin.serialization") version "2.4.20"
    application
}

group = "com.sprache"
version = "1.0.0"

repositories {
    mavenCentral()
}

val ktorVersion = "3.6.1"
val firestoreVersion = "3.43.1"

dependencies {
    implementation("com.google.cloud:google-cloud-firestore:$firestoreVersion")
    implementation("io.ktor:ktor-server-core-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-netty-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-content-negotiation-jvm:$ktorVersion")
    implementation("io.ktor:ktor-serialization-kotlinx-json-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-status-pages-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-cors-jvm:$ktorVersion")
    implementation("io.ktor:ktor-server-call-logging-jvm:$ktorVersion")
    implementation("com.auth0:java-jwt:4.5.0")
    implementation("com.h2database:h2:2.3.232")
    implementation("org.mindrot:jbcrypt:0.4")
    implementation("ch.qos.logback:logback-classic:1.5.18")

    testImplementation(kotlin("test"))
    testImplementation("io.ktor:ktor-server-test-host-jvm:$ktorVersion")
}

kotlin {
    // El código se compila y ejecuta con JDK 21 aunque Gradle/IntelliJ arranquen con otro JDK.
    jvmToolchain(21)
}

application {
    mainClass.set("com.sprache.ApplicationKt")
}

sourceSets {
    main {
        // El catálogo (actividades, lecciones, lecturas, teoría) se versiona como JSON.
        resources.srcDir("data/json")
    }
}

tasks.test {
    useJUnitPlatform()
}

tasks.named<JavaExec>("run") {
    // La base H2 local vive en backend-to-ktor/data sin importar desde dónde se lance Gradle.
    workingDir = projectDir
    standardInput = System.`in`
}
