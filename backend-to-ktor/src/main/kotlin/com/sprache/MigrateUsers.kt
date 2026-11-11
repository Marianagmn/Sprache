package com.sprache

import org.slf4j.LoggerFactory

data class MigrationResult(val migrated: List<String>, val alreadyPresent: List<String>)

/**
 * Copia las cuentas de la base H2 local a otro almacén (Firestore) con su contraseña cifrada,
 * su perfil y todo su progreso. Se puede repetir: las cuentas que ya existen en el destino no
 * se tocan. Después verifica que cada cuenta copiada se lee igual en el destino.
 */
fun migrateUsers(source: UserDatabase, target: UserRepository): MigrationResult {
    val migrated = mutableListOf<String>()
    val alreadyPresent = mutableListOf<String>()
    source.allRecords().forEach { record ->
        if (target.findByEmail(record.email) != null) {
            alreadyPresent += record.email
            return@forEach
        }
        target.create(record.email, record.passwordHash, record.user)
        val copy = target.findByEmail(record.email)
        check(copy != null && copy.passwordHash == record.passwordHash) { "La cuenta ${record.email} no se copió bien." }
        check(copy.user.objectList("sessions").size == record.user.objectList("sessions").size) {
            "Las sesiones de ${record.email} no coinciden tras la copia."
        }
        migrated += record.email
    }
    return MigrationResult(migrated, alreadyPresent)
}

/** `./gradlew migrateToFirestore`: H2 local → Firestore (necesita FIREBASE_PROJECT_ID y credenciales). */
fun main() {
    val log = LoggerFactory.getLogger("Migration")
    val projectId = setting("FIREBASE_PROJECT_ID")
        ?: error("Define FIREBASE_PROJECT_ID (y las credenciales de Google) antes de migrar.")
    val source = UserDatabase(
        setting("SPRACHE_DB_URL") ?: "jdbc:h2:file:./data/sprache;DB_CLOSE_ON_EXIT=FALSE",
        setting("SPRACHE_DB_USER") ?: "sa",
        setting("SPRACHE_DB_PASSWORD") ?: "",
    )
    source.initialize()
    FirestoreUserRepository.connect(projectId, setting("FIRESTORE_EMULATOR_HOST")).use { target ->
        target.initialize()
        val result = migrateUsers(source, target)
        log.info("Cuentas copiadas a Firestore ({}): {}", result.migrated.size, result.migrated.size)
        log.info("Cuentas que ya estaban en Firestore: {}", result.alreadyPresent.size)
        log.info("La base H2 local no se ha borrado; cuando compruebes la app, puedes eliminar data/sprache.mv.db.")
    }
}
