(function () {
	'use strict';

	/* ---------- Menú móvil: cerrar al tocar un enlace o con Escape ---------- */
	var menuToggle = document.getElementById( 'cc-menu-toggle' );
	if ( menuToggle ) {
		var nav = document.getElementById( 'cc-nav' );
		if ( nav ) {
			nav.querySelectorAll( 'a' ).forEach( function ( a ) {
				a.addEventListener( 'click', function () {
					menuToggle.checked = false;
				} );
			} );
		}
		document.addEventListener( 'keydown', function ( e ) {
			if ( 'Escape' === e.key ) {
				menuToggle.checked = false;
			}
		} );
	}

	/* ---------- Antes / después: tabs ---------- */
	document.querySelectorAll( '.cc-ad-slider-group' ).forEach( function ( group ) {
		var tabs = group.querySelectorAll( '[data-cc-ad-tab]' );
		var panels = group.querySelectorAll( '[data-cc-ad-panel]' );
		tabs.forEach( function ( tab ) {
			tab.addEventListener( 'click', function () {
				var idx = tab.getAttribute( 'data-cc-ad-tab' );
				tabs.forEach( function ( t ) { t.classList.remove( 'is-active' ); } );
				panels.forEach( function ( p ) { p.classList.remove( 'is-active' ); } );
				tab.classList.add( 'is-active' );
				group.querySelector( '[data-cc-ad-panel="' + idx + '"]' ).classList.add( 'is-active' );
			} );
		} );
	} );

	/* ---------- Antes / después: divisor arrastrable ---------- */
	document.querySelectorAll( '[data-cc-ad]' ).forEach( function ( frame ) {
		var before = frame.querySelector( '[data-cc-ad-before]' );
		var handle = frame.querySelector( '[data-cc-ad-handle]' );
		if ( ! before || ! handle ) {
			return;
		}

		function setPos( pct ) {
			pct = Math.max( 0, Math.min( 100, pct ) );
			before.style.width = pct + '%';
			handle.style.left = pct + '%';
			handle.setAttribute( 'aria-valuenow', Math.round( pct ) );
		}

		function pctFromClientX( clientX ) {
			var rect = frame.getBoundingClientRect();
			return ( ( clientX - rect.left ) / rect.width ) * 100;
		}

		var dragging = false;

		function onMove( clientX ) {
			if ( ! dragging ) { return; }
			setPos( pctFromClientX( clientX ) );
		}

		handle.addEventListener( 'mousedown', function () { dragging = true; } );
		window.addEventListener( 'mouseup', function () { dragging = false; } );
		window.addEventListener( 'mousemove', function ( e ) { onMove( e.clientX ); } );

		handle.addEventListener( 'touchstart', function () { dragging = true; }, { passive: true } );
		window.addEventListener( 'touchend', function () { dragging = false; } );
		window.addEventListener( 'touchmove', function ( e ) {
			if ( ! dragging ) { return; }
			onMove( e.touches[0].clientX );
		}, { passive: true } );

		frame.addEventListener( 'click', function ( e ) {
			if ( e.target === handle ) { return; }
			setPos( pctFromClientX( e.clientX ) );
		} );

		handle.addEventListener( 'keydown', function ( e ) {
			var current = parseFloat( handle.getAttribute( 'aria-valuenow' ) ) || 50;
			if ( 'ArrowLeft' === e.key ) { setPos( current - 5 ); }
			if ( 'ArrowRight' === e.key ) { setPos( current + 5 ); }
		} );

		setPos( 50 );
	} );

	/* ---------- Formulario de cotización: AJAX + handoff a WhatsApp ---------- */
	document.querySelectorAll( '[data-cc-form]' ).forEach( function ( form ) {
		form.addEventListener( 'submit', function ( e ) {
			e.preventDefault();
			var container = form.closest( '[data-cc-cotizacion]' );
			var submitBtn = form.querySelector( '.cc-form__submit' );
			var formData = new FormData( form );

			if ( submitBtn ) {
				submitBtn.disabled = true;
				submitBtn.textContent = 'Enviando...';
			}

			fetch( ccData.ajaxUrl + '?action=cc_submit_cotizacion', {
				method: 'POST',
				body: formData,
				credentials: 'same-origin'
			} )
				.then( function ( r ) { return r.json(); } )
				.then( function ( res ) {
					if ( res.success ) {
						var waLink = res.data.wa_link;
						container.innerHTML = '<div class="cc-form-cotizacion__exito">' +
							'<p>Gracias, recibimos tu solicitud. Respondemos por WhatsApp en menos de 12 horas hábiles.</p>' +
							( waLink ? '<a href="' + waLink + '" class="cc-btn cc-btn--whatsapp" target="_blank" rel="noopener">Continuar por WhatsApp</a>' : '' ) +
							'</div>';
					} else {
						var errBox = form.querySelector( '.cc-form-cotizacion__error' );
						if ( ! errBox ) {
							errBox = document.createElement( 'p' );
							errBox.className = 'cc-form-cotizacion__error';
							form.parentNode.insertBefore( errBox, form );
						}
						errBox.textContent = ( res.data && res.data.message ) || 'No pudimos enviar tu solicitud.';
						if ( submitBtn ) {
							submitBtn.disabled = false;
							submitBtn.textContent = 'Enviar y cotizar';
						}
					}
				} )
				.catch( function () {
					if ( submitBtn ) {
						submitBtn.disabled = false;
						submitBtn.textContent = 'Enviar y cotizar';
					}
				} );
		} );
	} );

	/* ---------- Forminator: handoff a WhatsApp con los datos del formulario detallado ---------- */
	document.addEventListener( 'forminator:form:submit:success', function ( e, formData ) {
		if ( ! formData || typeof formData.get !== 'function' ) {
			return;
		}
		var vehiculoLabels = { 'city-car': 'city car', sedan: 'sedán', hatchback: 'hatchback', suv: 'SUV', 'pick-up': 'pick up', moto: 'moto' };
		var nombre = formData.get( 'text-3' ) || '';
		var modelo = formData.get( 'text-1' ) || 'mi auto';
		var tipo = vehiculoLabels[ formData.get( 'select-1' ) ] || '';
		var servicioTexto = '';
		var selServicio = document.querySelector( 'select[name="select-2"] option:checked' );
		if ( selServicio ) { servicioTexto = selServicio.textContent; }
		var comuna = formData.get( 'text-2' ) || '';
		var retiro = formData.get( 'radio-1' ) === 'si';

		var msg = 'Hola! Soy ' + nombre + '. Quiero cotizar ' + ( servicioTexto ? servicioTexto.toLowerCase() : 'un servicio' ) +
			' para mi ' + modelo + ' (' + tipo + '). Comuna: ' + comuna + '.' + ( retiro ? ' Necesito retiro a domicilio.' : '' );

		var box = document.querySelector( '.forminator-response-message, .forminator-custom-form' );
		if ( box ) {
			var btn = document.createElement( 'a' );
			btn.href = 'https://wa.me/' + ccData.whatsapp + '?text=' + encodeURIComponent( msg );
			btn.target = '_blank';
			btn.rel = 'noopener';
			btn.className = 'cc-btn cc-btn--whatsapp cc-form-cotizacion__wa-detallado';
			btn.textContent = 'Continuar por WhatsApp';
			box.parentNode.insertBefore( btn, box.nextSibling );
		}
	} );
} )();
