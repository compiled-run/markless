package dev.markless.mobile.view

import android.content.Context
import android.view.MotionEvent
import android.view.ViewGroup
import android.view.Window
import android.view.inputmethod.InputMethodManager
import android.widget.EditText

/** A touch that starts outside the focused text field takes its focus and keyboard away, as a tap elsewhere does on the web. */
internal fun Window.blurFieldOutside(e: MotionEvent, field: EditText) {
	val at = IntArray(2).also { field.getLocationOnScreen(it) }
	if (e.rawX >= at[0] && e.rawX < at[0] + field.width && e.rawY >= at[1] && e.rawY < at[1] + field.height) return
	// The window takes the focus itself: offered to its views first, it would land on the first focusable one, maybe this field.
	(decorView as ViewGroup).apply {
		isFocusableInTouchMode = true
		descendantFocusability = ViewGroup.FOCUS_BEFORE_DESCENDANTS
		requestFocus()
		descendantFocusability = ViewGroup.FOCUS_AFTER_DESCENDANTS
	}
	(context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(field.windowToken, 0)
}
