package dev.markless.mobile.view

import android.content.Context
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.core.widget.NestedScrollView
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDragHandleView
import dev.markless.mobile.core.Node

/**
 * One `<native.sheet>`: Material's [BottomSheetDialog] around the sheet's content views, which the host builds at mount and
 * keeps while it is closed. The dialog is themed with Material 3's light bottom sheet theme over the host's context.
 */
internal class SystemSheet(
	context: Context,
	private val node: Node.Sheet,
	content: MarklessBox,
	/** The sheet came to rest at a snap point, its scroll view [width] by [height] device px. */
	private val onRest: (snapPoint: Double, width: Int, height: Int) -> Unit,
	private val closedByPlatform: () -> Unit,
	/** For styled content: how far its laid-out content reaches down at a snap point, in device px. */
	private val extent: ((snapPoint: Double) -> Int?)? = null,
) {
	// The sheet is its own window, so the activity never sees its touches.
	private val dialog = object : BottomSheetDialog(context, com.google.android.material.R.style.Theme_Material3_Light_BottomSheetDialog) {
		override fun dispatchTouchEvent(e: MotionEvent): Boolean {
			if (e.actionMasked == MotionEvent.ACTION_DOWN) (currentFocus as? EditText)?.let { window?.blurFieldOutside(e, it) }
			return super.dispatchTouchEvent(e)
		}
	}
	private val twoHeights = node.snapPoints.size == 2
	private lateinit var scrollView: NestedScrollView

	init {
		if (!node.modal) throw MarklessHostError("\"${node.id}\" is a sheet with modal false; Android builds modal sheets only")
		val scroll = NestedScrollView(dialog.context).also { scrollView = it }.apply {
			isFillViewport = true
			addView(content, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
		}
		val body = if (!twoHeights) scroll else LinearLayout(dialog.context).apply {
			orientation = LinearLayout.VERTICAL
			addView(BottomSheetDragHandleView(dialog.context), LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
			addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
		}
		dialog.setContentView(body, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
		// Snap points are fractions of the screen: one height is the sheet's own; with two the sheet is screen-tall and they are offsets.
		val only = node.snapPoints.singleOrNull()
		dialog.findViewById<FrameLayout>(com.google.android.material.R.id.design_bottom_sheet)!!.layoutParams.height =
			if (only != null && only < 1) (context.resources.displayMetrics.heightPixels * only).toInt() else ViewGroup.LayoutParams.MATCH_PARENT
		dialog.setCancelable(node.dismissible)
		dialog.setCanceledOnTouchOutside(node.dismissible)
		dialog.behavior.apply {
			skipCollapsed = true
			isHideable = node.dismissible
			if (twoHeights) {
				isFitToContents = false
				halfExpandedRatio = node.snapPoints[0].toFloat()
			}
		}
		dialog.window!!.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
		dialog.setOnShowListener {
			dialog.behavior.state = if (twoHeights) BottomSheetBehavior.STATE_HALF_EXPANDED else BottomSheetBehavior.STATE_EXPANDED
			if (only != null) fitContent(only)
			rest(dialog.behavior.state)
		}
		dialog.behavior.addBottomSheetCallback(object : BottomSheetBehavior.BottomSheetCallback() {
			override fun onStateChanged(sheet: View, state: Int) = rest(state)
			override fun onSlide(sheet: View, offset: Float) {}
		})
		dialog.setOnCancelListener { closedByPlatform() }
	}

	/** Styled content rests no taller than Dragon laid it out, as Chrome draws a drawer as tall as its content. */
	private fun fitContent(snapPoint: Double) {
		val reach = extent?.invoke(snapPoint) ?: return
		val frame = dialog.findViewById<FrameLayout>(com.google.android.material.R.id.design_bottom_sheet) ?: return
		scrollView.post {
			val unused = scrollView.height - reach
			if (unused <= 0) return@post
			frame.layoutParams = frame.layoutParams.apply { height = frame.height - unused }
		}
	}

	private fun rest(state: Int) {
		val snapPoint = when (state) {
			BottomSheetBehavior.STATE_HALF_EXPANDED -> node.snapPoints.first()
			BottomSheetBehavior.STATE_EXPANDED -> node.snapPoints.last()
			else -> return
		}
		// At half height Material moves the screen-tall sheet down: only its visible part is the content area.
		scrollView.post {
			val visible = android.graphics.Rect()
			scrollView.getGlobalVisibleRect(visible)
			onRest(snapPoint, visible.width(), visible.height())
		}
	}

	val showing: Boolean get() = dialog.isShowing

	fun open() {
		if (!dialog.isShowing) dialog.show()
	}

	/** The page closed it: no `dismiss` action follows. */
	fun close() {
		if (dialog.isShowing) dialog.dismiss()
	}
}
