# Registro de correcciones OCR del himnario

- Generado: `2026-12-08T23:32:06Z`
- Himnos semilla intactos: **#001, #150**
- Código de la app (`src/`, `src-tauri/`) y carpeta externa `d:\HIMNARIO`: **sin cambios**

## Resumen cuantitativo

| Fase | Incidencias iniciales | Resueltas automáticamente | Verificadas visualmente contra `.jpg` | Pendientes |
|---|---:|---:|---:|---:|
| Fase 1 — `weird_chars` (36) + `very_short_slide` (9) (44 diapositivas únicas) | 44 | 5 (comillas tipográficas `“”` permitidas) | 39 (incluye 4 cortas legítimas verificadas: `#018:3`, `#315:5,9,13`) | 0 |
| Fase 2 — `missing_bible_ref_on_cover` | 129 | 113 (`win_ocr_covers.ps1` + `reocr_covers.py`) | 16 | 0 |
| **Total** | **173** | **118** | **55** | **0** |

## Fase 1 — Letras corregidas o verificadas (`scripts/manual_slide_overrides.json`)

- **#018 — Load al Padre** (`03.jpg`) *(corta legítima verificada)*: `Ángeles, alabad. Alabadle, cielos. / Load a Jehová.`
- **#104 — La tumba le encerró** (`03.jpg` (Coro)): `Cristo la tumba venció; / y con gran poder resucitó; / ha vencido a la muerte y el dolor;`
- **#104 — La tumba le encerró** (`06.jpg` (Coro)): `Cristo la tumba venció; / y con gran poder resucitó; / ha vencido a la muerte y el dolor;`
- **#104 — La tumba le encerró** (`09.jpg` (Coro)): `Cristo la tumba venció; / y con gran poder resucitó; / ha vencido a la muerte y el dolor;`
- **#190 — Santo Espíritu de Cristo** (`03.jpg` (Coro)): `¡Cólmame! ¡Cólmame! / ¡Ven ahora y cólmame! / ¡Cólmame de tu presencia! / ¡Ven, oh ven y cólmame!`
- **#190 — Santo Espíritu de Cristo** (`04.jpg` (Estrofa 2)): `Santo Espíritu, lo puedes, / aunque cómo, no lo sé; / mas si tú mis ruegos oyes, / sé que puro yo seré.`
- **#190 — Santo Espíritu de Cristo** (`05.jpg` (Coro)): `¡Cólmame! ¡Cólmame! / ¡Ven ahora y cólmame! / ¡Cólmame de tu presencia! / ¡Ven, oh ven y cólmame!`
- **#190 — Santo Espíritu de Cristo** (`07.jpg` (Coro)): `¡Cólmame! ¡Cólmame! / ¡Ven ahora y cólmame! / ¡Cólmame de tu presencia! / ¡Ven, oh ven y cólmame!`
- **#190 — Santo Espíritu de Cristo** (`09.jpg` (Coro)): `¡Cólmame! ¡Cólmame! / ¡Ven ahora y cólmame! / ¡Cólmame de tu presencia! / ¡Ven, oh ven y cólmame!`
- **#191 — La nueva proclamad** (`07.jpg`): `es para el pecador / la aurora celestial / el fiel Consolador.`
- **#193 — Dios nos ha dado promesa** (`09.jpg` (Coro)): `Lluvias de gracia, / lluvias pedimos, Señor; / mándanos lluvias copiosas, / lluvias del Consolador.`
- **#195 — Abre mis ojos a la luz** (`07.jpg`): `La mies es mucha, ¡oh, Señor!; / obreros faltan de valor. / Heme aquí, Espíritu consolador.`
- **#315 — El Juicio empezó** (`05.jpg`) *(corta legítima verificada)*: `Cristo ofrece limpiarnos hoy.`
- **#315 — El Juicio empezó** (`09.jpg`) *(corta legítima verificada)*: `Cristo ofrece limpiarnos hoy.`
- **#315 — El Juicio empezó** (`13.jpg`) *(corta legítima verificada)*: `Cristo ofrece limpiarnos hoy.`
- **#346 — ¡Feliz el día!** (`05.jpg` (Estrofa 2)): `Del mundo oscuro ya salí: / de Cristo soy y mío es él; / su senda con placer seguí, / resuelto a serle siempre fiel.`
- **#357 — Jesús, tú eres mi alegría** (`06.jpg`): `Jesús, tú eres la esperanza / que da la paz al corazón. / Jesús, tú eres la energía / que mueve la vida a la acción.`
- **#357 — Jesús, tú eres mi alegría** (`07.jpg` (Estrofa 3)): `Jesús, tú eres mi camino, / verdad, vida y salvación. / Jesús, tú eres mi victoria, / motivo de mi adoración.`
- **#360 — En Jesucristo, mártir de paz** (`04.jpg` (Estrofa 2)): `En nuestras luchas, en el dolor, / en tristes horas de gran tentación, / calma le infunde, santo vigor, / nuevos alientos al corazón.`
- **#362 — Con sin igual amor** (`04.jpg` (Estrofa 2)): `Por mis pecados fui condenado, / mas hoy por Cristo soy perdonado; / del hondo abismo me levantó: / ya pertenezco a él.`
- **#362 — Con sin igual amor** (`06.jpg` (Estrofa 3)): `Mi corazón palpita de gozo, / Cristo es de Dios el don más precioso; / por redimirme su sangre dio, / ya pertenezco a él.`
- **#365 — Elevemos al Señor** (`02.jpg` (Estrofa 1)): `Elevemos al Señor nuestros himnos de loor, / pues los campos visitó con su rica bendición.`
- **#371 — Jesús te ama** (`03.jpg`): `Gracias te doy por tu sacrificio / que me dio la salvación.`
- **#372 — ¿Cómo agradecer?** (`07.jpg` (Estrofa 2)): `Quiero vivir, Señor, / para agradarte solo a ti; / y si algo puedo lograr / te daré la gloria, mi Salvador.`
- **#475 — El camino es escabroso** (`10.jpg` (Estrofa 3)): `¡Oh, cuán dulce el descanso / ha de ser en nuestro hogar! / ¡Ya se acerca Canaán! / ¡Ya se acerca Canaán,`
- **#475 — El camino es escabroso** (`11.jpg`): `donde todas nuestras penas / ya no volverán jamás! / ¡Cerca ya, ya se acerca Canaán!`
- **#478 — Sé fiel siempre, hermano** (`09.jpg`): `Entonces el gozo tu llanto echará, / corona de gloria tendrás. / ¡Hermano, sé fiel! Pronto escucharás`
- **#507 — Tentado, no cedas** (`04.jpg` (Estrofa 2)): `Evita el pecado, procura agradar / a Dios, a quien debes por siempre ensalzar; / no manche tus labios impúdica voz; / preserva tu vida de ofensas a Dios.`
- **#514 — ¡Despertad, despertad, oh cristianos!** (`02.jpg` (Estrofa 1)): `¡Despertad, despertad, oh cristianos! / Vuestro sueño funesto dejad; / que el cruel enemigo os acecha, / y cautivos os quiere llevar.`
- **#521 — Al Cristo ved** (`02.jpg` (Estrofa 1)): `Al Cristo ved, / de Dios el Hijo eterno; / ved al Señor, / el grande Creador;`
- **#521 — Al Cristo ved** (`03.jpg`): `todo abandona / por vivir cual siervo, / del mal rodeado / y presa del dolor.`
- **#521 — Al Cristo ved** (`05.jpg` (Estrofa 2)): `En oración / tu alma hoy derrama / ante su trono / por el pecador;`
- **#521 — Al Cristo ved** (`08.jpg` (Estrofa 3)): `Consagra fiel / tus bienes, mayordomo, / que del Señor / manejas el caudal,`
- **#521 — Al Cristo ved** (`09.jpg` (Estrofa 3)): `para que puedan / por el mundo todo / salvarse almas / del poder del mal.`
- **#522 — Suenen las palabras** (`02.jpg` (Estrofa 1)): `Suenen las palabras / del buen Salvador: / “¡Oh!, traedme el diezmo / al granero”.`
- **#522 — Suenen las palabras** (`03.jpg` (Estrofa 1)): `Aclamad a Cristo Dueño / y Creador, / dadle lo mejor primero.`
- **#522 — Suenen las palabras** (`04.jpg` (Coro)): `“Oh, traedme el diezmo / al granero, / probadme hoy”, dice / Jehová;`
- **#522 — Suenen las palabras** (`06.jpg` (Estrofa 2)): `Cristo nuevamente vuelve a decir: / “Con el diezmo y liberal ofrenda,`
- **#522 — Suenen las palabras** (`07.jpg` (Estrofa 2)): `muchos el mensaje hoy / podrán oír / y hallarán la santa senda”.`
- **#522 — Suenen las palabras** (`08.jpg` (Coro)): `“Oh, traedme el diezmo / al granero, / probadme hoy”, dice / Jehová;`
- **#522 — Suenen las palabras** (`10.jpg` (Estrofa 3)): `Dad a Dios mejor y más / completo don: / vuestra vida entera y vuestra / hacienda.`
- **#522 — Suenen las palabras** (`11.jpg` (Estrofa 3)): `Entregad a Cristo hoy el / corazón, / que es la más preciosa / ofrenda.`
- **#522 — Suenen las palabras** (`12.jpg` (Coro)): `“Oh, traedme el diezmo / al granero, / probadme hoy”, dice / Jehová;`
- **#523 — Los sabios dan su ciencia** (`02.jpg` (Estrofa 1)): `Los sabios dan su ciencia, / los ricos plenitud, / algunos dan sus fuerzas y otros su salud.`
- **#523 — Los sabios dan su ciencia** (`04.jpg` (Estrofa 2)): `El corazón amante, las alabanzas mil, / y ser perseverantes al ir en pos de él.`
- **#523 — Los sabios dan su ciencia** (`05.jpg` (Estrofa 2)): `Son estos los tesoros que / damos al Señor, / sus hijos más humildes con / todo nuestro amor.`
- **#523 — Los sabios dan su ciencia** (`06.jpg` (Estrofa 3)): `Y todos los deberes que nos / confiaron hoy / haremos con esfuerzo para / agradar a Dios.`
- **#524 — Traían en silencio presentes al Señor** (`02.jpg` (Estrofa 1)): `Traían en silencio / presentes al Señor; / su amor humilde y puro / les daba gran valor;`
- **#524 — Traían en silencio presentes al Señor** (`05.jpg` (Estrofa 2)): `Aparte de los otros / un pobre viador / miraba cómo daban / tributos al Señor.`
- **#525 — Con gratitud, llegamos** (`03.jpg` (Estrofa 2)): `Queremos devolverte / el diezmo sin tardar; / por eso hoy, fielmente, / lo vamos a entregar.`
- **#525 — Con gratitud, llegamos** (`04.jpg` (Estrofa 3)): `Con gozo, nuestra ofrenda / te damos, oh Señor; / acéptala cual prenda / de todo nuestro amor.`
- **#609 — ¡Oh jóvenes, venid!** (`07.jpg`): `con él a la batalla / salid sin vacilar. / ¡Vamos presto, compañeros, / vamos a luchar!`
- **#609 — ¡Oh jóvenes, venid!** (`10.jpg` (Estrofa 3)): `Las armas invencibles / del Jefe guiador / son el evangelio / y su gran amor.`
- **#610 — Escuchamos tu llamada** (`08.jpg` (Estrofa 3)): `Tú nos diste aptitudes, / que debemos emplear; / nuestro tiempo todo es tuyo, / te queremos ayudar.`
- **#613 — Hoy nos toca trabajar** (`10.jpg` (Estrofa 3)): `La victoria es nuestra ya, / Satanás vencido está. / A ninguno ha de faltar / voluntad, voluntad.`

## Fase 2 — Portadas corregidas (`scripts/cover_bible_refs.json`)

### Resueltas automáticamente por re-OCR de portadas (113)

- **#002 — Da gloria al Señor** (`01.jpg`): `Salmo 29:2`
- **#003 — Unidos en espíritu** (`01.jpg`): `Apocalipsis 5:11-13`
- **#004 — Alabanzas sin cesar** (`01.jpg`): `Salmo 34:1`
- **#005 — A ti, glorioso Dios** (`01.jpg`): `Salmo 96:1-3`
- **#006 — ¡Hosanna!** (`01.jpg`): `Marcos 11:9, 10`
- **#009 — Alabemos al Señor** (`01.jpg`): `Salmo 106:48`
- **#011 — Alma, bendice al Señor** (`01.jpg`): `Salmo 103:1-6`
- **#015 — Loámoste, oh Dios** (`01.jpg`): `1 Crónicas 29:13`
- **#016 — A nuestro Padre Dios** (`01.jpg`): `Salmo 66:1-4`
- **#018 — Load al Padre** (`01.jpg`): `Salmo 138:1, 2`
- **#021 — Gloria sea al Padre** (`01.jpg`): `Apocalipsis 4:8`
- **#022 — Jehová está en su santo templo** (`01.jpg`): `Habacuc 2:2`
- **#031 — ¡Oh, Senor! al orar** (`01.jpg`): `Hebreos 40:1`
- **#042 — Queda, Señor** (`01.jpg`): `Efesios 3:17`
- **#048 — Oh Dios, si he ofendido un corazón** (`01.jpg`): `Salmo 130:4`
- **#058 — Grande es el amor divino** (`01.jpg`): `Efesios 2:4, 5`
- **#059 — Mirad qué amor** (`01.jpg`): `1 Juan 3:1`
- **#075 — Grande es Jehová** (`01.jpg`): `1 Crónicas 16:25`
- **#085 — Allá en el pesebre** (`01.jpg`): `Lucas 2:7`
- **#103 — Jesús resucitado** (`01.jpg`): `Apocalipsis 1:17, 18`
- **#104 — La tumba le encerró** (`01.jpg`): `Mateo 28:2-4`
- **#106 — Tuya es la gloria** (`01.jpg`): `Mateo 28:2`
- **#107 — Canto el gran amor** (`01.jpg`): `Gálatas 2:20`
- **#116 — Cristo está a mi lado** (`01.jpg`): `Efesios 3:19`
- **#117 — No sé por qué** (`01.jpg`): `1 Timoteo 1:15`
- **#119 — De su trono, mi Jesús** (`01.jpg`): `Efesios 5:2`
- **#120 — ¡Cuánto me alegra!** (`01.jpg`): `Juan 150:9`
- **#131 — Bendito es el nombre de Jesús** (`01.jpg`): `Apocalipsis 19:1`
- **#133 — Venid, con cánticos venid** (`01.jpg`): `Apocalipsis 5:9`
- **#134 — Cual mirra fragante** (`01.jpg`): `Apocalipsis 19:6`
- **#138 — De mi amante Salvador** (`01.jpg`): `Hechos 4:12`
- **#143 — Digno eres tú** (`01.jpg`): `Apocalipsis 5:9`
- **#144 — Mi Salvador** (`01.jpg`): `Filipenses 3:8`
- **#153 — Ved a Cristo** (`01.jpg`): `Hebreos 2:9`
- **#157 — ¡Majestad!** (`01.jpg`): `Judas 1:25`
- **#193 — Dios nos ha dado promesa** (`01.jpg`): `Ezequiel 34:26`
- **#198 — Desciende, Espíritu de amor** (`01.jpg`): `Mateo 3:16`
- **#199 — Movidos por tu Espíritu** (`01.jpg`): `Hechos 1:8`
- **#200 — Bautízanos hoy** (`01.jpg`): `Marcos 1:5-11`
- **#203 — Santo Espíritu llena mi vida** (`01.jpg`): `Hechos 1:8`
- **#210 — Huye cual ave** (`01.jpg`): `Salmos 121:1-3`
- **#221 — Puertas abiertas encontrarán** (`01.jpg`): `Mateo 25:10-12`
- **#246 — Te quiero, mi Señor** (`01.jpg`): `Salmo 42:1, 2`
- **#251 — No yo, sino él** (`01.jpg`): `Gálatas 2:20`
- **#252 — Dejo el mundo** (`01.jpg`): `Santiago 4:4`
- **#255 — Oh Cristo, te adoro** (`01.jpg`): `Juan 9:35-38`
- **#257 — Oh ven, te invito, Cristo** (`01.jpg`): `Lucas 2:7`
- **#258 — Tú dejaste tu trono** (`01.jpg`): `Lucas 2:7`
- **#261 — Salvador, a ti me rindo** (`01.jpg`): `Lucas 14:33`
- **#266 — Vivo por Cristo** (`01.jpg`): `Gálatas 2:20`
- **#299 — Hay vida en mirar** (`01.jpg`): `Isaías 45:22`
- **#318 — En la mansión de mi Señor** (`01.jpg`): `Apocalipsis 21:4`
- **#321 — Allá sobre montes** (`01.jpg`): `Apocalipsis 21:10, 11`
- **#326 — Un día yo he de faltar** (`01.jpg`): `1 Corintios 13:12`
- **#327 — Jerusalén, mi amado hogar** (`01.jpg`): `Apocalipsis 21:10, 11`
- **#328 — ¿Nos veremos junto al río?** (`01.jpg`): `Apocalipsis 22:1`
- **#329 — En la célica morada** (`01.jpg`): `Apocalipsis 21:5`
- **#331 — La mañana gloriosa** (`01.jpg`): `Apocalipsis 21:23`
- **#332 — En la tierra adonde iré** (`01.jpg`): `Apocalipsis 21:4`
- **#334 — Cuánto anhelo llegar** (`01.jpg`): `Apocalipsis 22:4`
- **#336 — Del bello país he leído** (`01.jpg`): `1 Corintios 20:9`
- **#337 — Nunca más adiós** (`01.jpg`): `1 Corintios 20:9`
- **#338 — Las riberas de dicha inmortal** (`01.jpg`): `Apocalipsis 22:1-5`
- **#340 — ¡Oh, qué música divina!** (`01.jpg`): `Deuteronomio 12:10`
- **#344 — Entonad un himno** (`01.jpg`): `Hebreos 10:35-37`
- **#352 — Gozaos, Cristo es Rey** (`01.jpg`): `Filipenses 4:4`
- **#354 — Voy caminando** (`01.jpg`): `Mateo 28:20`
- **#359 — Regocijaos siempre** (`01.jpg`): `Filipenses 4:4`
- **#363 — Hay un canto nuevo en mi ser** (`01.jpg`): `Filipenses 2:9`
- **#365 — Elevemos al Señor** (`01.jpg`): `Mateo 13:24-30`
- **#366 — En Cristo hallo amigo** (`01.jpg`): `Romanos 7:25`
- **#367 — Gracias, Dios** (`01.jpg`): `2 Corintios 9:15`
- **#374 — Dulce comunión** (`01.jpg`): `1 Juan 1:3`
- **#377 — A los pies de Jesucristo** (`01.jpg`): `Lucas 100:39`
- **#379 — Habla, Senor, a mi alma** (`01.jpg`): `1 Samuel 3:9-10`
- **#390 — Soy yo, Señor** (`01.jpg`): `Lucas 18:1`
- **#391 — ¿Le importará a Jesús?** (`01.jpg`): `1 Pedro 5:7`
- **#393 — Mi fe contempla a ti** (`01.jpg`): `2 Corintios 5:7`
- **#399 — En estos tiempos** (`01.jpg`): `1 Corintios 10:4`
- **#405 — Sé quién es Jesús** (`01.jpg`): `Mateo 28:20`
- **#412 — Todas las promesas** (`01.jpg`): `2 Pedro 1:3, 4`
- **#418 — Padre, yo vengo a ti** (`01.jpg`): `Isaías 63:16`
- **#420 — Nunca desmayes** (`01.jpg`): `1 Pedro 5:7`
- **#423 — Pertenezco a mi Rey** (`01.jpg`): `1 Corintios 6:19, 20`
- **#427 — Lleva todo tu pesar a Cristo** (`01.jpg`): `1 Pedro 5:7`
- **#429 — Él puede** (`01.jpg`): `Hebreos 7:25`
- **#431 — A el mis problemas le doy** (`01.jpg`): `1 Pedro 5:7`
- **#433 — Conmigo marcha un ángel** (`01.jpg`): `Salmo 34:7`
- **#436 — Él vive hoy** (`01.jpg`): `1 Corintios 15:20`
- **#458 — Orad por mí** (`01.jpg`): `Santiago 5:16`
- **#485 — Unidos en verdad** (`01.jpg`): `Juan 17:21`
- **#489 — Solo anhelo, Cristo amado** (`01.jpg`): `Filipenses 2:13`
- **#492 — ¡Trabajad! ¡Trabajad!** (`01.jpg`): `Hageo 2:4`
- **#497 — Manos** (`01.jpg`): `Mateo 20:27, 28`
- **#511 — Marcharé en la divina luz** (`01.jpg`): `Apocalipsis 3:5`
- **#522 — Suenen las palabras** (`01.jpg`): `Malaquías 3:10`
- **#532 — Sagrado es el amor** (`01.jpg`): `Juan 13:34`
- **#554 — Con Cristo avanza hoy** (`01.jpg`): `1 Pedro 5:2-4`
- **#557 — ¿Qué estás haciendo por Cristo?** (`01.jpg`): `Hechos 20:24`
- **#564 — Pronto la noche viene** (`01.jpg`): `Juan 9:4`
- **#565 — ¡Ve, ve oh Sion!** (`01.jpg`): `Isaías 52:7`
- **#566 — Centinelas del Maestro** (`01.jpg`): `Isaías 52:7, 8`
- **#597 — Oración por un niño** (`01.jpg`): `Lucas 2:22`
- **#599 — En este bello día** (`01.jpg`): `Mateo 21:15, 16`
- **#600 — Cuando venga Jesucristo** (`01.jpg`): `Malaquías 3:17`
- **#602 — Es el amor divino** (`01.jpg`): `Juan 4:8`
- **#606 — Llama Jesús, el Buen Pastor** (`01.jpg`): `Mateo 10:6`
- **#607 — Nítido rayo por Cristo** (`01.jpg`): `Mateo 5:14`
- **#608 — Corazones siempre alegres** (`01.jpg`): `Salmo 32:11`
- **#609 — ¡Oh jóvenes, venid!** (`01.jpg`): `1 Juan 2:13`
- **#610 — Escuchamos tu llamada** (`01.jpg`): `1 Timoteo 40:12`
- **#611 — Oh, juventud del Rey** (`01.jpg`): `1 Juan 2:14`
- **#612 — Jesús te necesita hoy** (`01.jpg`): `2 Timoteo 1:7, 8`

### Resueltas mediante verificación visual directa contra `01.jpg` (16)

- **#166 — Siervos de Dios, la trompeta tocad** (`01.jpg`): `Joel 2:1`
- **#172 — Promesa dulce** (`01.jpg`): `Juan 14:1-3`
- **#174 — Mira los hitos** (`01.jpg`): `Daniel 2:31-44`
- **#175 — Ved a Cristo, que se acerca** (`01.jpg`): `Isaías 25:9`
- **#180 — Sí, lo veremos** (`01.jpg`): `Isaías 25:9`
- **#183 — No me olvidé de ti** (`01.jpg`): `Isaías 49:15`
- **#188 — Gran alegría** (`01.jpg`): `Isaías 35:10`
- **#189 — Cristo muy pronto vendrá** (`01.jpg`): `Juan 14:1-3`
- **#214 — Mientras Jesús te llama** (`01.jpg`): `Hebreos 4:7`
- **#316 — Hay un mundo feliz más allá** (`01.jpg`): `Apocalipsis 22:5`
- **#453 — Cómo ser cual Cristo** (`01.jpg`): `Filipenses 2:5`
- **#538 — Hoy es día de reposo** (`01.jpg`): `Ezequiel 20:20`
- **#598 — Cristo, yo te seguiré** (`01.jpg`): `Lucas 9:57`
- **#603 — Yo temprano busco a Cristo** (`01.jpg`): `1 Pedro 2:21`
- **#604 — Bellas las manitas son** (`01.jpg`): `Mateo 20:27, 28`
- **#605 — Jesús tiene tiempo** (`01.jpg`): `Mateo 19:13-15`
