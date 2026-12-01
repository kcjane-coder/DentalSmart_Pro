<?php

namespace App\Http\Controllers\Api\Staff;

use App\Http\Controllers\Controller;
use App\Models\Service;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ServiceController extends Controller
{
    public function index()
    {
        $services = Service::orderBy('service_id', 'desc')->get();

        return response()->json([
            'services' => $services
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'service_name' => 'required|string|max:255',
            'description' => 'nullable|string',
            'price' => 'required|numeric|min:0',
            'duration_minutes' => 'required|integer|min:1',
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
        ]);

        $validated['status'] = $validated['status'] ?? 'active';

        $service = Service::create($validated);

        return response()->json([
            'message' => 'Service added successfully!',
            'service' => $service
        ], 201);
    }

    public function show($id)
    {
        $service = Service::findOrFail($id);

        return response()->json([
            'service' => $service
        ]);
    }

    public function update(Request $request, $id)
    {
        $service = Service::findOrFail($id);

        $validated = $request->validate([
            'service_name' => 'sometimes|required|string|max:255',
            'description' => 'sometimes|nullable|string',
            'price' => 'sometimes|required|numeric|min:0',
            'duration_minutes' => 'sometimes|required|integer|min:1',
            'status' => ['sometimes', 'required', Rule::in(['active', 'inactive'])],
        ]);

        $service->update($validated);

        return response()->json([
            'message' => 'Service updated successfully!',
            'service' => $service->fresh()
        ]);
    }

    public function destroy($id)
    {
        $service = Service::findOrFail($id);

        $service->update([
            'status' => 'inactive'
        ]);

        return response()->json([
            'message' => 'Service deactivated successfully!',
            'service' => $service->fresh()
        ]);
    }
}