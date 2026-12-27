package com.example.mistareasapp.core.backup

/**
 * La copia diaria: solo se hace si la base pasa la comprobación. Si está dañada no se copia ni se
 * purga nada, para que las copias buenas sigan ahí. Si [integra] no puede comprobarlo, lanza.
 */
fun copiaDiaria(integra: () -> Boolean, registrarDanada: () -> Unit, copiarYPurgar: () -> Unit) {
    if (integra()) copiarYPurgar() else registrarDanada()
}
