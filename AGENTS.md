# Frontend de Agromax

## Selectores

- Usa `SelectField` en formularios y filtros que necesitan eventos y validación de formulario. Usa `PickerSelect` cuando el componente trabaja directamente con el valor elegido.
- Usa `SearchableSelect` para buscar entre opciones. Activa `allowCustom` si el campo también admite texto libre.
- En selectores especializados, reutiliza `dropdown-trigger`, `dropdown-panel` y `dropdown-option`. Usa el color de marca y muestra una marca junto a la opción seleccionada. Conserva el foco, la navegación con teclado, las opciones deshabilitadas y el cierre con Escape.
- El `<select>` nativo queda como respaldo interno de `SelectField`. Los campos visibles usan los desplegables compartidos, también en móvil y dentro de modales.
