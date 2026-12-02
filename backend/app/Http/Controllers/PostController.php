<?php

namespace App\Http\Controllers;

use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class PostController extends Controller
{
    // ========================================
    // CHECK STAFF ACCESS
    // ========================================

    private function isStaff(Request $request)
    {
        return $request->user()->role === 'staff';
    }

    // ========================================
    // COMMON POST COUNTS
    // ========================================

    private function addPostCounts($query, $userId)
    {
        return $query->addSelect([
            // TOTAL LIKES
            'likes_count' => DB::table('post_likes')
                ->selectRaw('COUNT(*)')
                ->whereColumn('post_likes.post_id', 'posts.post_id'),

            // CHECK IF CURRENT USER LIKED THE POST
            'liked_by_me' => DB::table('post_likes')
                ->selectRaw('COUNT(*) > 0')
                ->whereColumn('post_likes.post_id', 'posts.post_id')
                ->where('post_likes.user_id', $userId),

            // TOTAL COMMENTS
            'comments_count' => DB::table('post_comments')
                ->selectRaw('COUNT(*)')
                ->whereColumn('post_comments.post_id', 'posts.post_id'),
        ]);
    }

    // ========================================
    // DISPLAY ACTIVE POSTS
    // Staff: All active posts
    // Patient: Published active posts only
    // ========================================

    public function index(Request $request)
    {
        $userId = $request->user()->id;

        $query = Post::query()
            ->whereNull('archive_at');

        $this->addPostCounts($query, $userId);

        $query->orderByDesc('created_at');

        if ($request->user()->role === 'patient') {
            $query->where('is_published', true);
        }

        return response()->json([
            'message' => 'Active posts retrieved successfully.',
            'posts' => $query->get(),
        ]);
    }

    // ========================================
    // CREATE POST - STAFF ONLY
    // ========================================

    public function store(Request $request)
    {
        if (!$this->isStaff($request)) {
            return response()->json([
                'message' => 'Unauthorized. Staff only.',
            ], 403);
        }

        $validated = $request->validate([
            'caption' => 'required|string',
            'image' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:5120',
            'is_published' => 'nullable|boolean',
        ]);

        $imagePath = null;

        if ($request->hasFile('image')) {
            $imagePath = $request->file('image')
                ->store('posts', 'public');
        }

        $post = Post::create([
            'caption' => $validated['caption'],
            'image' => $imagePath,
            'media_path' => $imagePath,
            'media_type' => $imagePath ? 'image' : null,
            'is_published' => $request->boolean('is_published', true),
            'archive_at' => null,
        ]);

        return response()->json([
            'message' => 'Post created successfully!',
            'post' => $post,
        ], 201);
    }

    // ========================================
    // VIEW SINGLE ACTIVE POST
    // ========================================

    public function show(Request $request, $postId)
    {
        $userId = $request->user()->id;

        $query = Post::where('post_id', $postId)
            ->whereNull('archive_at');

        $this->addPostCounts($query, $userId);

        $post = $query->first();

        if (!$post) {
            return response()->json([
                'message' => 'Post not found.',
                'requested_post_id' => $postId,
            ], 404);
        }

        if (
            $request->user()->role === 'patient'
            && !$post->is_published
        ) {
            return response()->json([
                'message' => 'Post not found.',
            ], 404);
        }

        return response()->json([
            'post' => $post,
        ]);
    }

    // ========================================
    // UPDATE ACTIVE POST - STAFF ONLY
    // ========================================

    public function update(Request $request, $postId)
    {
        if (!$this->isStaff($request)) {
            return response()->json([
                'message' => 'Unauthorized. Staff only.',
            ], 403);
        }

        $post = Post::where('post_id', $postId)
            ->whereNull('archive_at')
            ->first();

        if (!$post) {
            return response()->json([
                'message' => 'Active post not found.',
                'requested_post_id' => $postId,
            ], 404);
        }

        $validated = $request->validate([
            'caption' => 'sometimes|required|string',
            'image' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:5120',
            'is_published' => 'sometimes|boolean',
        ]);

        $data = [];

        if (isset($validated['caption'])) {
            $data['caption'] = $validated['caption'];
        }

        if ($request->hasFile('image')) {
            if ($post->image) {
                Storage::disk('public')->delete($post->image);
            }

            $imagePath = $request->file('image')
                ->store('posts', 'public');

            $data['image'] = $imagePath;
            $data['media_path'] = $imagePath;
            $data['media_type'] = 'image';
        }

        if ($request->has('is_published')) {
            $data['is_published'] = $request->boolean('is_published');
        }

        $post->update($data);

        return response()->json([
            'message' => 'Post updated successfully!',
            'post' => $post->fresh(),
        ]);
    }

    // ========================================
    // ARCHIVE POST - STAFF ONLY
    // ========================================

    public function archive(Request $request, $postId)
    {
        if (!$this->isStaff($request)) {
            return response()->json([
                'message' => 'Unauthorized. Staff only.',
            ], 403);
        }

        $post = Post::where('post_id', $postId)
            ->whereNull('archive_at')
            ->first();

        if (!$post) {
            return response()->json([
                'message' => 'Active post not found.',
                'requested_post_id' => $postId,
            ], 404);
        }

        $post->archive_at = now();
        $post->save();

        return response()->json([
            'message' => 'Post moved to archive successfully!',
            'post' => $post,
        ]);
    }

    // ========================================
    // DISPLAY ARCHIVED POSTS - STAFF ONLY
    // ========================================

    public function archived(Request $request)
    {
        if (!$this->isStaff($request)) {
            return response()->json([
                'message' => 'Unauthorized. Staff only.',
            ], 403);
        }

        $userId = $request->user()->id;

        $query = Post::whereNotNull('archive_at');

        $this->addPostCounts($query, $userId);

        $posts = $query->orderByDesc('archive_at')->get();

        return response()->json([
            'message' => 'Archived posts retrieved successfully.',
            'posts' => $posts,
        ]);
    }

    // ========================================
    // RESTORE ARCHIVED POST - STAFF ONLY
    // ========================================

    public function restore(Request $request, $postId)
    {
        if (!$this->isStaff($request)) {
            return response()->json([
                'message' => 'Unauthorized. Staff only.',
            ], 403);
        }

        $post = Post::where('post_id', $postId)
            ->whereNotNull('archive_at')
            ->first();

        if (!$post) {
            return response()->json([
                'message' => 'Archived post not found.',
                'requested_post_id' => $postId,
            ], 404);
        }

        $post->archive_at = null;
        $post->save();

        return response()->json([
            'message' => 'Post restored successfully!',
            'post' => $post,
        ]);
    }

    // ========================================
    // PERMANENT DELETE - STAFF ONLY
    // Archived posts only
    // ========================================

    public function forceDelete(Request $request, $postId)
    {
        if (!$this->isStaff($request)) {
            return response()->json([
                'message' => 'Unauthorized. Staff only.',
            ], 403);
        }

        $post = Post::where('post_id', $postId)
            ->whereNotNull('archive_at')
            ->first();

        if (!$post) {
            return response()->json([
                'message' => 'Archived post not found.',
                'requested_post_id' => $postId,
            ], 404);
        }

        // DELETE IMAGE FROM STORAGE
        $imagePaths = array_unique(array_filter([
            $post->image,
            $post->media_path,
        ]));

        foreach ($imagePaths as $path) {
            Storage::disk('public')->delete($path);
        }

        // PERMANENTLY DELETE POST
        $post->delete();

        return response()->json([
            'message' => 'Post permanently deleted!',
        ]);
    }
}
