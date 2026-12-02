<?php

namespace App\Http\Controllers;

use App\Models\Discount;
use App\Models\Post;
use Illuminate\Http\Request;

class DiscountController extends Controller
{
    // Display all clinic-wide discounts
    public function index()
    {
        $discounts = Discount::with('post')
            ->latest()
            ->get();

        return response()->json($discounts);
    }

    // Get published posts for the discount form
    public function options()
    {
        $posts = Post::where('is_published', true)
            ->whereNull('archive_at')
            ->latest()
            ->get();

        return response()->json([
            'posts' => $posts,
        ]);
    }

    // Create clinic-wide discount
    public function store(Request $request)
    {
        $validated = $request->validate([
            'post_id' => 'nullable|exists:posts,post_id',
            'discount_percentage' => 'required|numeric|min:1|max:100',
            'start_date' => 'required|date|after_or_equal:today',
            'end_date' => 'required|date|after_or_equal:start_date',
        ]);

        if (!empty($validated['post_id'])) {
            $post = Post::findOrFail($validated['post_id']);

            if (!$post->is_published || $post->archive_at !== null) {
                return response()->json([
                    'message' => 'Please select a published, non-archived post.',
                ], 422);
            }
        }

        $discount = Discount::create([
            'post_id' => $validated['post_id'] ?? null,
            'discount_percentage' => $validated['discount_percentage'],
            'start_date' => $validated['start_date'],
            'end_date' => $validated['end_date'],
            'status' => 'active',
        ]);

        return response()->json([
            'message' => 'Clinic-wide discount created successfully.',
            'discount' => $discount->load('post'),
        ], 201);
    }

    // View one discount
    public function show($id)
    {
        $discount = Discount::with('post')->findOrFail($id);

        return response()->json($discount);
    }

    // Update discount
    public function update(Request $request, $id)
    {
        $discount = Discount::findOrFail($id);

        $validated = $request->validate([
            'post_id' => 'nullable|exists:posts,post_id',
            'discount_percentage' => 'required|numeric|min:1|max:100',
            'start_date' => 'required|date',
            'end_date' => 'required|date|after_or_equal:start_date',
            'status' => 'sometimes|required|in:active,inactive',
        ]);

        if (!empty($validated['post_id'])) {
            $post = Post::findOrFail($validated['post_id']);

            if (!$post->is_published || $post->archive_at !== null) {
                return response()->json([
                    'message' => 'Please select a published, non-archived post.',
                ], 422);
            }
        }

        $discount->update($validated);

        return response()->json([
            'message' => 'Clinic-wide discount updated successfully.',
            'discount' => $discount->fresh()->load('post'),
        ]);
    }

    // Delete discount
    public function destroy($id)
    {
        $discount = Discount::findOrFail($id);

        $discount->delete();

        return response()->json([
            'message' => 'Discount deleted successfully.',
        ]);
    }
}
