<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
   
public function up(): void
{
    Schema::table('notifications', function (Blueprint $table) {
        $table->unsignedBigInteger('appointment_id')
            ->nullable()
            ->change();
    });
}

public function down(): void
{
    Schema::table('notifications', function (Blueprint $table) {
        // Keep appointment_id nullable to avoid
        // deleting notifications during rollback.
    });
}

};